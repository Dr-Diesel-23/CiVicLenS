from __future__ import annotations

from app.config import settings


def test_health(client):
    response = client.get("/api/health")
    assert response.status_code == 200
    assert response.json()["status"] == "ok"


def test_meta_contains_seeded_categories(client):
    response = client.get("/api/meta")
    assert response.status_code == 200
    payload = response.json()
    category_ids = {category["id"] for category in payload["categories"]}
    assert {
        "potholes",
        "garbage",
        "water",
        "power",
        "streetlight",
        "traffic",
        "waterlogging",
    } <= category_ids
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
    # Keyword matches are evidence, but never a fake high AI confidence.
    assert 0.4 <= payload["confidence"] <= 0.62
    assert "pothole" in payload["evidence"]


def test_classify_splits_waterlogging_from_traffic(client):
    waterlogged = client.post(
        "/api/classify",
        data={
            "description": (
                "Knee-deep water on the road after rain, the stormwater drain "
                "is overflowing near the junction."
            ),
            "locality": "Bellandur",
        },
    )
    assert waterlogged.status_code == 200, waterlogged.text
    assert waterlogged.json()["category_id"] == "waterlogging"
    assert waterlogged.json()["department_short_name"] == "BBMP"

    short = client.post(
        "/api/classify",
        data={
            "description": "Waterlogging on 80ft Road near the junction.",
            "locality": "Bellandur",
        },
    )
    assert short.status_code == 200, short.text
    assert short.json()["category_id"] == "waterlogging"
    assert "waterlogging" in short.json()["evidence"]

    signal = client.post(
        "/api/classify",
        data={
            "description": "The traffic signal is dead at the junction and traffic is backing up.",
            "locality": "Marathahalli",
        },
    )
    assert signal.status_code == 200, signal.text
    assert signal.json()["category_id"] == "traffic"
    assert signal.json()["department_short_name"] == "BTP"


def test_classify_without_evidence_is_low_confidence(client):
    response = client.post(
        "/api/classify",
        data={"description": "Something is wrong near my house."},
    )
    assert response.status_code == 200, response.text
    payload = response.json()
    assert payload["evidence"] == []
    assert payload["confidence"] <= 0.25
    assert "No matching keywords" in payload["notes"]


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


def test_integration_meta_and_geocode_disabled(client):
    payload = client.get("/api/meta").json()
    assert payload["integrations"] == {
        "reverse_geocoding": False,
        "telegram": False,
        "web_push": False,
        "x_posting": False,
    }

    health = client.get("/api/health").json()
    assert health["integrations"]["reverse_geocoding"] is False

    response = client.get("/api/geo/reverse?lat=12.9352&lng=77.6245")
    assert response.status_code == 503
    assert "disabled" in response.json()["detail"].lower()

    push = client.get("/api/push/public-key")
    assert push.status_code == 200
    assert push.json() == {"configured": False, "public_key": None}


def test_report_address_and_social_fields(client):
    login = _login(client, "9876500020", "Address Tester")
    headers = {"Authorization": f"Bearer {login.json()['access_token']}"}

    created = client.post(
        "/api/reports",
        headers=headers,
        data={
            "category_id": "potholes",
            "locality": "Koramangala",
            "address": "41, Mahayogi Vemana Road, Koramangala 4th Block",
            "description": "A pothole is right outside the cafe entrance.",
            "latitude": "12.9352",
            "longitude": "77.6245",
        },
    )
    assert created.status_code == 201, created.text
    report = created.json()["report"]
    assert report["address"] == "41, Mahayogi Vemana Road, Koramangala 4th Block"
    assert report["x_post_id"] is None
    assert report["x_post_url"] is None
    assert report["tagged_on_social"] is False

    me = client.get("/api/auth/me", headers=headers)
    assert me.json()["telegram_linked"] is False


def test_alert_and_x_endpoints_are_authenticated(client):
    owner = _login(client, "9876500021", "Owner")
    owner_headers = {"Authorization": f"Bearer {owner.json()['access_token']}"}
    report = client.post(
        "/api/reports",
        headers=owner_headers,
        data={
            "category_id": "garbage",
            "locality": "BTM Layout",
            "description": "Overflowing bin near the bus stand.",
        },
    ).json()["report"]

    assert client.get("/api/telegram/status").status_code == 401
    assert client.post("/api/telegram/link").status_code == 401
    assert (
        client.post(
            "/api/push/subscribe",
            json={
                "endpoint": "https://push.example.com/subscription/abc",
                "keys": {"p256dh": "x" * 20, "auth": "y" * 10},
            },
        ).status_code
        == 401
    )
    assert client.post(f"/api/reports/{report['id']}/tweet").status_code == 401

    other = _login(client, "9876500022", "Other")
    other_headers = {"Authorization": f"Bearer {other.json()['access_token']}"}

    assert client.post(f"/api/reports/{report['id']}/tweet", headers=other_headers).status_code == 403

    tweet = client.post(f"/api/reports/{report['id']}/tweet", headers=owner_headers)
    assert tweet.status_code == 503
    assert "not configured" in tweet.json()["detail"]

    status = client.get("/api/telegram/status", headers=owner_headers)
    assert status.status_code == 200
    assert status.json()["configured"] is False

    link = client.post("/api/telegram/link", headers=owner_headers)
    assert link.status_code == 503

    push = client.post(
        "/api/push/subscribe",
        headers=owner_headers,
        json={
            "endpoint": "https://push.example.com/subscription/abc",
            "keys": {"p256dh": "x" * 20, "auth": "y" * 10},
        },
    )
    assert push.status_code == 503


def test_otp_request_and_verify(client):
    response = client.post(
        "/api/auth/otp/request",
        json={"name": "Asha R.", "phone": "9876500101"},
    )
    assert response.status_code == 200, response.text
    payload = response.json()
    assert payload["delivery"] == "console"
    assert payload["debug_code"] is not None
    assert len(payload["debug_code"]) == 6
    assert payload["expires_in"] > 0
    assert payload["is_new_user"] is True
    assert payload["name"] == "Asha R."

    verify = client.post(
        "/api/auth/otp/verify",
        json={
            "challenge_id": payload["challenge_id"],
            "phone": "9876500101",
            "code": payload["debug_code"],
        },
    )
    assert verify.status_code == 200, verify.text
    assert verify.json()["user"]["phone"] == "9876500101"
    assert verify.json()["user"]["name"] == "Asha R."
    assert verify.json()["user"]["role"] == "citizen"
    token = verify.json()["access_token"]

    me = client.get("/api/auth/me", headers={"Authorization": f"Bearer {token}"})
    assert me.status_code == 200
    assert me.json()["telegram_linked"] is False


def test_otp_fast2sms_uses_template_and_hides_code(client, monkeypatch):
    from app.services import otp as otp_service

    captured: dict[str, object] = {}

    class FakeResponse:
        status_code = 200

        def json(self):
            return {"return": True, "message": "OTP sent successfully"}

    def fake_post(url, **kwargs):
        captured["url"] = url
        captured.update(kwargs)
        return FakeResponse()

    monkeypatch.setattr(settings, "otp_delivery", "fast2sms")
    monkeypatch.setattr(settings, "fast2sms_api_key", "test-key")
    monkeypatch.setattr(settings, "fast2sms_otp_id", "template-1")
    monkeypatch.setattr(otp_service.httpx, "post", fake_post)

    response = client.post(
        "/api/auth/otp/request",
        json={"name": "SMS User", "phone": "9876500130"},
    )
    assert response.status_code == 200, response.text
    payload = response.json()
    assert payload["delivery"] == "sms"
    # Never leak the code to the browser once real SMS is configured.
    assert payload["debug_code"] is None
    assert str(captured["url"]).endswith("/dev/otp/send")
    body = captured["json"]
    assert body["mobile"] == "9876500130"
    assert body["otp_id"] == "template-1"
    assert len(body["otp"]) == settings.otp_length


def test_otp_verifies_authority_with_code(client):
    response = client.post(
        "/api/auth/otp/request",
        json={
            "name": "Inspector Rao",
            "phone": "9876500222",
            "authority_code": "CIVIC-AUTH",
            "department_id": "bbmp",
        },
    )
    assert response.status_code == 200, response.text
    payload = response.json()
    verify = client.post(
        "/api/auth/otp/verify",
        json={
            "challenge_id": payload["challenge_id"],
            "phone": "9876500222",
            "code": payload["debug_code"],
        },
    )
    assert verify.status_code == 200
    assert verify.json()["user"]["role"] == "authority"
    assert verify.json()["user"]["department"]["short_name"] == "BBMP"


def test_otp_rejects_wrong_code(client):
    response = client.post(
        "/api/auth/otp/request",
        json={"name": "Bad User", "phone": "9876500102"},
    )
    payload = response.json()
    verify = client.post(
        "/api/auth/otp/verify",
        json={
            "challenge_id": payload["challenge_id"],
            "phone": "9876500102",
            "code": "000000",
        },
    )
    assert verify.status_code == 401

    # Exhaust remaining attempts
    for _ in range(settings.otp_max_attempts - 1):
        verify = client.post(
            "/api/auth/otp/verify",
            json={
                "challenge_id": payload["challenge_id"],
                "phone": "9876500102",
                "code": "000000",
            },
        )
    assert verify.status_code == 429


def test_otp_rate_limits_resend(client):
    first = client.post(
        "/api/auth/otp/request",
        json={"name": "Resend User", "phone": "9876500103"},
    )
    assert first.status_code == 200
    second = client.post(
        "/api/auth/otp/request",
        json={"name": "Resend User", "phone": "9876500103"},
    )
    assert second.status_code == 429


def test_otp_new_number_requires_name(client):
    response = client.post(
        "/api/auth/otp/request",
        json={"phone": "9876500120"},
    )
    assert response.status_code == 409, response.text
    detail = response.json()["detail"]
    assert detail["code"] == "registration_required"
    assert "name" in detail["message"].lower()


def test_otp_recurring_login_does_not_need_name(client):
    # Create the account through the legacy endpoint, then sign in with OTP
    # using only the phone number.
    created = _login(client, "9876500121", "Returning Citizen")
    assert created.status_code == 200

    response = client.post(
        "/api/auth/otp/request",
        json={"phone": "9876500121"},
    )
    assert response.status_code == 200, response.text
    payload = response.json()
    assert payload["is_new_user"] is False
    assert payload["name"] == "Returning Citizen"

    verify = client.post(
        "/api/auth/otp/verify",
        json={
            "challenge_id": payload["challenge_id"],
            "phone": "9876500121",
            "code": payload["debug_code"],
        },
    )
    assert verify.status_code == 200
    assert verify.json()["user"]["name"] == "Returning Citizen"


def test_phone_validation_rejects_fake_numbers(client):
    for bad_phone in ("1234567890", "0000000000", "abcdefghij"):
        response = client.post(
            "/api/auth/otp/request",
            json={"name": "Fake Number", "phone": bad_phone},
        )
        assert response.status_code == 400, (bad_phone, response.text)


def test_otp_rejects_expired_code(client):
    from app.config import settings
    import time

    response = client.post(
        "/api/auth/otp/request",
        json={"name": "Expired User", "phone": "9876500104"},
    )
    payload = response.json()
    time.sleep(settings.otp_ttl_seconds + 1)
    verify = client.post(
        "/api/auth/otp/verify",
        json={
            "challenge_id": payload["challenge_id"],
            "phone": "9876500104",
            "code": payload["debug_code"],
        },
    )
    assert verify.status_code == 401
