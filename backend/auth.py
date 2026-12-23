from fastapi import Depends, Header, HTTPException, status
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from sqlalchemy.orm import Session

import crud
import models
import schemas
from database import SessionLocal
from security import create_access_token, create_refresh_token, decode_token, ACCESS_TOKEN_EXPIRE_MINUTES, REFRESH_TOKEN_EXPIRE_DAYS
from datetime import datetime, timedelta, timezone

# Swagger / Bearer scheme
bearer_scheme = HTTPBearer(auto_error=False)


def _role_value(role: object) -> str:
    return role.value if hasattr(role, "value") else str(role)


def get_db():
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()


def _display_name_for_user(db: Session, user: models.User) -> str:
    if _role_value(user.role) == models.UserRole.ADMIN.value:
        return "FORGR Admin"

    if user.linked_profile_id is None:
        return user.email.split("@")[0].replace(".", " ").title()

    student = db.query(models.Student).filter(models.Student.id == user.linked_profile_id).first()
    if student is None:
        return user.email.split("@")[0].replace(".", " ").title()

    if _role_value(user.role) == models.UserRole.PARENT.value:
        return f"Parent of {student.name}"

    return student.name


def build_user_response(db: Session, user: models.User) -> schemas.AuthUserResponse:
    student_id = None
    if user.linked_profile_id is not None:
        student = db.query(models.Student).filter(models.Student.id == user.linked_profile_id).first()
        student_id = student.student_id if student is not None else None
    elif _role_value(user.role) == "student":
        # Fallback: match by email or link to first active student record
        student = db.query(models.Student).filter(
            models.Student.email == user.email,
            models.Student.institution_id == user.institution_id,
        ).first()
        if not student:
            student = db.query(models.Student).filter(
                models.Student.institution_id == user.institution_id
            ).first()
        if student:
            student_id = student.student_id
            user.linked_profile_id = student.id
            try:
                db.commit()
            except Exception:
                db.rollback()

    return schemas.AuthUserResponse(
        id=user.id,
        name=_display_name_for_user(db, user),
        email=user.email,
        role=_role_value(user.role),
        linked_profile_id=user.linked_profile_id,
        student_id=student_id,
        created_at=user.created_at,
    )


def issue_token_response(db: Session, user: models.User) -> schemas.LoginResponse:
    payload = {
        "sub": str(user.id),
        "email": user.email,
        "role": _role_value(user.role),
        "user_id": user.id,
        "linked_profile_id": user.linked_profile_id,
    }
    access_token = create_access_token(payload)
    refresh_token = create_refresh_token(payload)
    crud.store_jwt_session(
        db,
        user,
        access_token,
        "access",
        datetime.now(timezone.utc) + timedelta(minutes=ACCESS_TOKEN_EXPIRE_MINUTES),
    )
    crud.store_jwt_session(
        db,
        user,
        refresh_token,
        "refresh",
        datetime.now(timezone.utc) + timedelta(days=REFRESH_TOKEN_EXPIRE_DAYS),
    )
    return schemas.LoginResponse(
        access_token=access_token,
        refresh_token=refresh_token,
        token_type="bearer",
        user=build_user_response(db, user),
    )


def register_user(db: Session, payload: schemas.RegisterRequest, institution_id: int = 1) -> schemas.LoginResponse:
    user = crud.create_user(db, payload, institution_id=institution_id)
    return issue_token_response(db, user)


def login_user(db: Session, payload: schemas.LoginRequest) -> schemas.LoginResponse:
    user = crud.authenticate_user(db, payload)
    return issue_token_response(db, user)


def refresh_user_tokens(db: Session, refresh_token: str) -> schemas.LoginResponse:
    payload = decode_token(refresh_token, expected_type="refresh")
    user_id = int(payload["sub"])
    user = crud.get_user_by_id(db, user_id)
    if user is None:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="User not found.")
    try:
        token = crud.consume_auth_token(db, refresh_token, "refresh")
    except ValueError as exc:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Refresh token is invalid or has expired.") from exc
    if token.id != user.id:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Refresh token does not belong to this user.")
    return issue_token_response(db, user)


def get_current_user(
    credentials: HTTPAuthorizationCredentials | None = Depends(bearer_scheme),
    authorization: str | None = Header(default=None),
    db: Session = Depends(get_db),
) -> models.User:
    token = None
    if credentials and credentials.credentials:
        token = credentials.credentials
    elif authorization and authorization.startswith("Bearer "):
        token = authorization.removeprefix("Bearer ").strip()

    if not token:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Missing bearer token.")

    try:
        payload = decode_token(token, expected_type="access")
        user_id = int(payload["sub"])
    except Exception:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Invalid or expired access token.")

    user = crud.get_user_by_id(db, user_id)
    if user is None:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="User not found.")
    if not crud.is_jwt_session_active(db, user.id, token, "access"):
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Access token has been revoked or expired.")
    if _role_value(user.role) != "super_admin":
        institution = db.query(models.Institution).filter(
            models.Institution.id == user.institution_id
        ).first()
        if institution is None or not institution.is_active:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="Institution membership is inactive or invalid.",
            )

    return user


def require_role(*roles: str):
    allowed_roles = {role for role in roles}

    def dependency(current_user: models.User = Depends(get_current_user)) -> models.User:
        current_role = _role_value(current_user.role)
        if current_role not in allowed_roles:
            raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="You do not have access to this resource.")
        return current_user

    return dependency


def require_super_admin():
    return require_role("super_admin")


def check_student_access(current_user: models.User, target_student_id: str, db: Session) -> None:
    """
    Enforces Horizontal Privilege Escalation (IDOR) prevention.
    - Admins, Faculty, and Placement Cell can access cohort records.
    - Students can ONLY access their own student records.
    - Parents can ONLY access their linked ward.
    """
    role = _role_value(current_user.role)
    target = db.query(models.Student).filter(models.Student.student_id == target_student_id).first()
    if target is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Student record not found.")
    scoped_target = db.query(models.Student).filter(
        models.Student.student_id == target_student_id,
        models.Student.institution_id == current_user.institution_id,
    ).first()
    if role != "super_admin":
        if scoped_target is None:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="Access denied: Student belongs to a different institution.",
            )
    if role in ("super_admin", "admin", "faculty", "placement_cell"):
        return

    if role == "student":
        student = None
        if current_user.linked_profile_id:
            student = db.query(models.Student).filter(models.Student.id == current_user.linked_profile_id).first()
        if not student:
            student = db.query(models.Student).filter(models.Student.email == current_user.email).first()

        if not student or student.student_id != target_student_id:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="Access denied: You can only access your own student records.",
            )
        return

    if role == "parent":
        if not current_user.linked_profile_id:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="Access denied: No linked student record for this parent account.",
            )
        student = db.query(models.Student).filter(models.Student.id == current_user.linked_profile_id).first()
        if not student or student.student_id != target_student_id:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="Access denied: You can only access your linked ward's records.",
            )
        return

    if role == "recruiter":
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Access denied: Recruiters cannot access full academic records directly.",
        )

    raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Access denied.")
