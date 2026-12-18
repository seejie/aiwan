from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import select
from sqlalchemy.orm import Session

from ..auth import create_access_token, get_current_user, hash_password, pick_avatar_color, verify_password
from ..database import get_db
from ..models import User
from ..schemas import AuthResponse, LoginRequest, RegisterRequest, UserOut

router = APIRouter(prefix="/api/auth", tags=["认证"])


@router.post("/register", response_model=AuthResponse, status_code=201, summary="注册新账号")
def register(body: RegisterRequest, db: Session = Depends(get_db)):
    username = body.username.strip().lower()
    if db.scalar(select(User).where(User.username == username)):
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="该用户名已被注册")
    nickname = (body.nickname or body.username).strip()
    user = User(
        username=username,
        nickname=nickname,
        password_hash=hash_password(body.password),
        avatar_color=pick_avatar_color(username),
    )
    db.add(user)
    db.commit()
    db.refresh(user)
    return AuthResponse(access_token=create_access_token(user), user=UserOut.model_validate(user))


@router.post("/login", response_model=AuthResponse, summary="账号密码登录")
def login(body: LoginRequest, db: Session = Depends(get_db)):
    username = body.username.strip().lower()
    user = db.scalar(select(User).where(User.username == username))
    if not user or not verify_password(body.password, user.password_hash):
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="用户名或密码错误")
    return AuthResponse(access_token=create_access_token(user), user=UserOut.model_validate(user))


@router.get("/me", response_model=UserOut, summary="获取当前登录用户")
def me(current_user: User = Depends(get_current_user)):
    return current_user


@router.post("/logout", summary="退出登录")
def logout(current_user: User = Depends(get_current_user)):
    return {"ok": True, "username": current_user.username}
