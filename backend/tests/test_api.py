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

    first = client.patch(f"/api/reports/{report_id}/status", json={})
    assert first.status_code == 200
    assert first.json()["status"] == "Acknowledged"

    second = client.patch(f"/api/reports/{report_id}/status", json={})
    assert second.json()["status"] == "In Progress"

    resolved = client.patch(
        f"/api/reports/{report_id}/status",
        json={"status": "Resolved", "remark": "Crew patched the road."},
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
