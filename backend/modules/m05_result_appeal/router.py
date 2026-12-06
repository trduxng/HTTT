from fastapi import APIRouter

router = APIRouter(prefix="/api/m05", tags=["M05 - Kết quả (MB03) & Phúc tra (MB04-05)"])


@router.get("/ping")
def ping():
    return {"module": "m05_result_appeal", "owner": "TV2 - Dương Công Lương", "status": "ready"}
