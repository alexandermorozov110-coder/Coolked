import os
import json
import shutil
import hashlib
from fastapi import FastAPI, UploadFile, File, Form, HTTPException
from fastapi.staticfiles import StaticFiles
from fastapi.responses import JSONResponse, FileResponse

app = FastAPI()

os.makedirs("static/uploads", exist_ok=True)
app.mount("/static", StaticFiles(directory="static"), name="static")

DB_FILE = "tracks.json"
USERS_FILE = "users.json"

def hash_password(password: str) -> str:
    return hashlib.sha256(password.encode("utf-8")).hexdigest()

def load_json(filename, default):
    if os.path.exists(filename):
        with open(filename, "r", encoding="utf-8") as f:
            return json.load(f)
    return default

def save_json(filename, data):
    with open(filename, "w", encoding="utf-8") as f:
        json.dump(data, f, ensure_ascii=False, indent=4)

@app.get("/")
async def read_root():
    return FileResponse("templates/index.html")

@app.get("/api/tracks")
async def get_tracks():
    default_tracks = [{
        "id": 1,
        "title": "Демо Трек",
        "artist": "Первый Артист",
        "file_url": "/static/uploads/demo.mp3",
        "cover_url": "",
        "plays": 0
    }]
    return JSONResponse(content=load_json(DB_FILE, default_tracks))

@app.post("/api/play/{track_id}")
async def increment_play(track_id: int):
    tracks = load_json(DB_FILE, [])
    for t in tracks:
        if t["id"] == track_id:
            t["plays"] = t.get("plays", 0) + 1
            save_json(DB_FILE, tracks)
            return JSONResponse(content={"plays": t["plays"]})
    return JSONResponse(content={"plays": 0})

@app.post("/api/register")
async def register(username: str = Form(...), password: str = Form(...)):
    users = load_json(USERS_FILE, [])
    if any(u["username"].lower() == username.lower() for u in users):
        raise HTTPException(status_code=400, detail="Такой пользователь уже существует")
    
    new_user = {
        "id": len(users) + 1,
        "username": username,
        "password": hash_password(password),
        "likes": [],
        "playlists": {}
    }
    users.append(new_user)
    save_json(USERS_FILE, users)
    return JSONResponse(content={"username": username, "likes": [], "playlists": {}})

@app.post("/api/login")
async def login(username: str = Form(...), password: str = Form(...)):
    users = load_json(USERS_FILE, [])
    hashed = hash_password(password)
    for u in users:
        if u["username"].lower() == username.lower() and u["password"] == hashed:
            return JSONResponse(content={
                "username": u["username"],
                "likes": u.get("likes", []),
                "playlists": u.get("playlists", {})
            })
    raise HTTPException(status_code=401, detail="Неверный логин или пароль")

@app.get("/api/user/{username}")
async def get_user_data(username: str):
    users = load_json(USERS_FILE, [])
    for u in users:
        if u["username"].lower() == username.lower():
            return JSONResponse(content={
                "likes": u.get("likes", []),
                "playlists": u.get("playlists", {})
            })
    return JSONResponse(content={"likes": [], "playlists": {}})

@app.post("/api/like")
async def toggle_like(username: str = Form(...), track_id: int = Form(...)):
    users = load_json(USERS_FILE, [])
    for u in users:
        if u["username"].lower() == username.lower():
            likes = u.setdefault("likes", [])
            if track_id in likes:
                likes.remove(track_id)
            else:
                likes.append(track_id)
            save_json(USERS_FILE, users)
            return JSONResponse(content={"likes": likes})
    raise HTTPException(status_code=404, detail="Пользователь не найден")

@app.post("/api/playlists/create")
async def create_playlist(username: str = Form(...), name: str = Form(...)):
    users = load_json(USERS_FILE, [])
    for u in users:
        if u["username"].lower() == username.lower():
            playlists = u.setdefault("playlists", {})
            if name not in playlists:
                playlists[name] = []
                save_json(USERS_FILE, users)
            return JSONResponse(content={"playlists": playlists})
    raise HTTPException(status_code=404, detail="Пользователь не найден")

@app.post("/api/playlists/add")
async def add_to_playlist(username: str = Form(...), name: str = Form(...), track_id: int = Form(...)):
    users = load_json(USERS_FILE, [])
    for u in users:
        if u["username"].lower() == username.lower():
            playlists = u.setdefault("playlists", {})
            track_list = playlists.setdefault(name, [])
            if track_id not in track_list:
                track_list.append(track_id)
                save_json(USERS_FILE, users)
            return JSONResponse(content={"playlists": playlists})
    raise HTTPException(status_code=404, detail="Пользователь не найден")

@app.post("/api/upload")
async def upload_track(
    title: str = Form(...),
    artist: str = Form(...),
    audio: UploadFile = File(...),
    cover: UploadFile = File(None)
):
    tracks = load_json(DB_FILE, [])
    new_id = len(tracks) + 1

    audio_filename = f"{new_id}_{audio.filename}"
    audio_path = f"static/uploads/{audio_filename}"
    with open(audio_path, "wb") as buffer:
        shutil.copyfileobj(audio.file, buffer)

    cover_url = ""
    if cover and cover.filename:
        cover_filename = f"{new_id}_{cover.filename}"
        cover_path = f"static/uploads/{cover_filename}"
        with open(cover_path, "wb") as buffer:
            shutil.copyfileobj(cover.file, buffer)
        cover_url = f"/static/uploads/{cover_filename}"

    new_track = {
        "id": new_id,
        "title": title,
        "artist": artist,
        "file_url": f"/static/uploads/{audio_filename}",
        "cover_url": cover_url,
        "plays": 0
    }

    tracks.append(new_track)
    save_json(DB_FILE, tracks)
    return JSONResponse(content={"status": "ok", "track": new_track})
