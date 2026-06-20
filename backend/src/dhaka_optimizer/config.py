from pathlib import Path
from dotenv import load_dotenv
import os

load_dotenv()

ROOT = Path(__file__).resolve().parents[2]
DATA_DIR = ROOT / "data"
CACHE_DIR = DATA_DIR / "cache"
DEPOT = {"name": "Tejgaon Hub", "lat": 23.7644, "lng": 90.3938}
OSRM_BASE_URL = os.getenv("OSRM_BASE_URL", "http://router.project-osrm.org").rstrip("/")
USE_OSRM = os.getenv("USE_OSRM", "false").lower() == "true"
TOMTOM_API_KEY = os.getenv("TOMTOM_API_KEY", "")
PUBLIC_BASE_URL = os.getenv("PUBLIC_BASE_URL", "").rstrip("/")
DISPATCH_DB = Path(os.getenv("DISPATCH_DB", DATA_DIR / "dispatch.db"))

CACHE_DIR.mkdir(parents=True, exist_ok=True)
