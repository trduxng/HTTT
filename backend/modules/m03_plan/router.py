from fastapi import APIRouter

router = APIRouter(prefix="/api/m03", tags=["M03 - Phân hệ Kế hoạch (MB01)"])


@router.get("/ping")
def ping():
    return {"module": "m03_plan", "owner": "TV2 - Dương Công Lương", "status": "ready"}
