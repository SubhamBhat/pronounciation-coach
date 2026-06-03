from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from app.api.routes import router

app = FastAPI(title="Pronunciation Coach API")

# Configure CORS for local frontend development
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"], # In production, replace with your frontend's actual URL
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Register the router
app.include_router(router, prefix="/api")

if __name__ == "__main__":
    import uvicorn
    # reload=True automatically restarts the server when you save code changes
    uvicorn.run("main:app", host="0.0.0.0", port=8000, reload=True)