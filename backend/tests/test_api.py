from __future__ import annotations


def test_health(client):
    response = client.get("/api/health")
    assert response.status_code == 200
    assert response.json()["status"] == "ok"


def test_meta_contains_seeded_categories(client):
    response = client.get("/api/meta")
    assert response.status_code == 200
    payload = response.json()
    category_ids = {category["id"] for category in payload["categories"]}
    assert {"potholes", "garbage", "water", "power", "streetlight", "traffic"} <= category_ids
    assert payload["statuses"] == ["Submitted", "Acknowledged", "In Progress", "Resolved"]


def test_create_track_and_advance_report(client):
    response = client.post(
        "/api/reports",
        data={
            "category_id": "potholes",
            "locality": "Koramangala",
            "description": "A deep pothole is blocking the bus lane near the school.",
            "reporter_name": "Test Citizen",
        },
    )
    assert response.status_code == 201, response.text
    payload = response.json()
    report = payload["report"]
    assert report["tracking_number"].startswith("CL-BLR-")
    assert report["status"] == "Submitted"
    assert report["department"]["short_name"] == "BBMP"
    assert payload["possible_duplicate"] is None

    report_id = report["id"]
    tracked = client.get(f"/api/reports/{report_id}")
    assert tracked.status_code == 200
    assert tracked.json()["tracking_number"] == report["tracking_number"]

    login = _login(
        client,
        "9876500100",
        "BBMP Engineer",
        authority_code="CIVIC-AUTH",
        department_id="bbmp",
    )
    headers = {"Authorization": f"Bearer {login.json()['access_token']}"}

    first = client.patch(
        f"/api/reports/{report_id}/status", json={}, headers=headers
    )
    assert first.status_code == 200
    assert first.json()["status"] == "Acknowledged"

    second = client.patch(
        f"/api/reports/{report_id}/status", json={}, headers=headers
    )
    assert second.json()["status"] == "In Progress"

    resolved = client.patch(
        f"/api/reports/{report_id}/status",
        json={"status": "Resolved", "remark": "Crew patched the road."},
        headers=headers,
    )
    assert resolved.json()["status"] == "Resolved"
    assert resolved.json()["authority_remark"] == "Crew patched the road."


def test_mark_actions(client):
    created = client.post(
        "/api/reports",
        data={
            "category_id": "garbage",
            "locality": "HSR Layout",
            "description": "Garbage has not been collected for three days.",
        },
    ).json()["report"]

    response = client.patch(
        f"/api/reports/{created['id']}/actions",
        json={"tagged_on_social": True, "submitted_to_portal": True},
    )
    assert response.status_code == 200
    assert response.json()["tagged_on_social"] is True
    assert response.json()["submitted_to_portal"] is True


def test_flags_nearby_duplicate(client):
    first = client.post(
        "/api/reports",
        data={
            "category_id": "streetlight",
            "locality": "Malleshwaram",
            "description": "Streetlight is out on the park lane.",
            "latitude": "13.003",
            "longitude": "77.570",
        },
    ).json()
    assert first["possible_duplicate"] is None

    second = client.post(
        "/api/reports",
        data={
            "category_id": "streetlight",
            "locality": "Malleshwaram",
            "description": "Another complaint about the same dark streetlight.",
            "latitude": "13.0031",
            "longitude": "77.5701",
        },
    ).json()
    assert second["possible_duplicate"] is not None
    assert second["possible_duplicate"]["id"] == first["report"]["id"]


def test_classify_uses_keywords_when_no_vlm(client):
    response = client.post(
        "/api/classify",
        data={
            "description": "Deep pothole near a school causing accidents, road is broken.",
            "locality": "Jayanagar",
        },
    )
    assert response.status_code == 200, response.text
    payload = response.json()
    assert payload["category_id"] == "potholes"
    assert payload["severity"] == "high"
    assert payload["department_short_name"] == "BBMP"
    assert payload["engine"] == "heuristic"
    assert "Jayanagar" in payload["description"]


def test_rejects_non_image_upload(client):
    response = client.post(
        "/api/classify",
        files={"image": ("notes.txt", b"not an image", "text/plain")},
    )
    assert response.status_code == 415


def _login(client, phone: str, name: str = "Test User", **extra):
    return client.post(
        "/api/auth/login",
        json={"name": name, "phone": phone, **extra},
    )


def test_login_and_my_reports(client):
    login = _login(client, "9876500001", "Asha")
    assert login.status_code == 200, login.text
    payload = login.json()
    assert payload["user"]["role"] == "citizen"
    token = payload["access_token"]
    headers = {"Authorization": f"Bearer {token}"}

    me = client.get("/api/auth/me", headers=headers)
    assert me.status_code == 200
    assert me.json()["phone"] == "9876500001"

    created = client.post(
        "/api/reports",
        headers=headers,
        data={
            "category_id": "water",
            "locality": "Indiranagar",
            "description": "No water since morning on 12th Main.",
        },
    )
    assert created.status_code == 201, created.text
    assert created.json()["report"]["user_id"] == payload["user"]["id"]
    assert created.json()["report"]["reporter_name"] == "Asha"

    mine = client.get("/api/reports?mine=true", headers=headers)
    assert mine.status_code == 200
    assert {item["id"] for item in mine.json()["items"]} == {
        created.json()["report"]["id"]
    }

    anonymous = client.get("/api/reports?mine=true")
    assert anonymous.status_code == 401


def test_authority_login_requires_valid_code(client):
    wrong = _login(client, "9876500002", "Inspector", authority_code="NOPE")
    assert wrong.status_code == 401

    ok = _login(
        client,
        "9876500002",
        "Inspector",
        authority_code="CIVIC-AUTH",
        department_id="bbmp",
    )
    assert ok.status_code == 200, ok.text
    assert ok.json()["user"]["role"] == "authority"
    assert ok.json()["user"]["department"]["short_name"] == "BBMP"


def test_department_alone_cannot_create_authority(client):
    bypass = _login(client, "9876500010", "Sneaky", department_id="bbmp")
    assert bypass.status_code == 401


def test_status_updates_require_authority_and_department(client):
    report = client.post(
        "/api/reports",
        data={
            "category_id": "potholes",
            "locality": "Jayanagar",
            "description": "Broken road surface near the bus stop.",
        },
    ).json()["report"]
    endpoint = f"/api/reports/{report['id']}/status"

    assert client.patch(endpoint, json={}).status_code == 401

    citizen = _login(client, "9876500011", "Citizen")
    citizen_headers = {
        "Authorization": f"Bearer {citizen.json()['access_token']}"
    }
    assert client.patch(endpoint, json={}, headers=citizen_headers).status_code == 403

    wrong_department = _login(
        client,
        "9876500012",
        "BTP Officer",
        authority_code="CIVIC-AUTH",
        department_id="btp",
    )
    wrong_headers = {
        "Authorization": f"Bearer {wrong_department.json()['access_token']}"
    }
    assert client.patch(endpoint, json={}, headers=wrong_headers).status_code == 403


def test_report_sla_fields_and_department_filter(client):
    created = client.post(
        "/api/reports",
        data={
            "category_id": "traffic",
            "locality": "Marathahalli",
            "description": "Signal is dead at the junction, traffic is backing up.",
        },
    ).json()["report"]

    assert created["sla_hours"] == 12
    assert created["sla_due_at"] > created["created_at"]
    assert created["is_overdue"] is False

    filtered = client.get("/api/reports?department_id=btp")
    assert filtered.status_code == 200
    assert all(item["department"]["id"] == "btp" for item in filtered.json()["items"])
    assert any(
        item["id"] == created["id"] for item in filtered.json()["items"]
    )
