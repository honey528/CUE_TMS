from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from database.connection import get_connection
from routers.capture_title_router import router as capture_title_router
from routers.standard_auth_router import router as standard_auth_router
from routers.inc_dec_notes_router import router as inc_dec_notes_router
from routers.transport_modification_router import router as transport_modification_router
from routers.inlieu_router import router as inlieu_router
from routers.copy_wepe_router import router as copy_wepe_router
from routers.vetting_router import router as vetting_router
from routers.link_delink_router import router as link_delink_router
from routers.dashboard_router import router as dashboard_router
from routers.unit_entitlement_router import router as unit_entitlement_router

app = FastAPI(title="CUE TMS Backend")


app.add_middleware(
    CORSMiddleware,
    allow_origins=[
        "http://localhost:5173",
        "http://localhost:5174",
        "http://127.0.0.1:5173",
        "http://127.0.0.1:5174",
        "http://localhost:3000",
        "http://127.0.0.1:3000",
        "http://localhost:4173",
        "http://127.0.0.1:4173",
        # Staging server — both HTTP and HTTPS must be whitelisted
        "http://131.3.54.120",
        "https://131.3.54.120",
    ],
    allow_origin_regex=r"https?://(localhost|127\.0\.0\.1|131\.3\.54\.120)(:\d+)?",
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(capture_title_router)
app.include_router(standard_auth_router)
app.include_router(inc_dec_notes_router)
app.include_router(transport_modification_router)
app.include_router(inlieu_router)
app.include_router(copy_wepe_router)
app.include_router(vetting_router)
app.include_router(link_delink_router)
app.include_router(dashboard_router)
app.include_router(unit_entitlement_router)



@app.get("/health")
def health_check():
    return {"status": "ok", "message": "CUE TMS backend is running"}


@app.get("/health/db")
def health_check_db():
    try:
        connection = get_connection()
        cursor = connection.cursor()
        cursor.execute("SELECT 1 FROM dual")
        result = cursor.fetchone()
        cursor.close()
        connection.close()
        return {"status": "ok", "message": "Database connection successful", "result": result[0]}
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Database connection failed: {str(e)}")