from fastapi import APIRouter

router = APIRouter(prefix="/api/m01", tags=["M01 - Xác thực & RBAC"])


@router.get("/ping")
def ping():
    return {"module": "m01_auth", "owner": "TV1 - Đào Việt Toàn", "status": "ready"}
