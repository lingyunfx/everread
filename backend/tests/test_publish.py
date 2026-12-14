from tests.conftest import upload_ready


def test_publish_shelf(client, alice, bob, samples):
    own = upload_ready(client, alice, samples / "示例UTF8.txt")["id"]
    hidden = upload_ready(client, alice, samples / "示例中文.epub")["id"]
    foreign = upload_ready(client, bob, samples / "示例文本书.pdf")["id"]
    client.delete(f"/api/v1/shelf/{hidden}", headers=alice)
    url = "/api/v1/shelf/actions/publish"
    ids = [own, own, hidden, foreign]
    assert client.post(url, json=ids).status_code == 401
    assert client.post(url, json=ids, headers=alice).json() == {"published": 1, "skipped": 2}
    assert client.post(url, json=ids, headers=alice).json()["published"] == 0
    public = client.get("/api/v1/library", headers=bob).json()
    assert {i["book"]["id"] for i in public}.intersection(ids) == {own}


def test_upload_public(client, alice, bob, samples):
    for name, expected in [("示例UTF8.txt", "public"), ("加密.pdf", "private")]:
        r = client.post("/api/v1/books", headers=alice, files={"file": (name, (samples / name).read_bytes())},
                        data={"publish": "true"})
        assert r.status_code == 201
        assert r.json()["visibility"] == "private"
        url = "/api/v1/books/" + r.json()["id"]
        assert client.get(url, headers=alice).json()["visibility"] == expected
        assert client.get(url, headers=bob).status_code == (200 if expected == "public" else 404)
