import copy
import json
import os
import hashlib
import secrets
from datetime import datetime, timedelta, timezone
from collections import Counter

from sqlalchemy import func as sa_func
from sqlalchemy.orm import Session
import models
import schemas
import ml_service
from security import hash_password, verify_password


# ── Profile template fallback ─────────────────────────────────────

DEFAULT_PROFILE_TEMPLATE = {
    "attendance_percent": 82,
    "marks": {
        "Mathematics": 78,
        "DSA": 84,
        "DBMS": 76,
        "Operating Systems": 72,
    },
    "skills": [
        {"name": "Python", "score": 73},
        {"name": "Java", "score": 66},
        {"name": "SQL", "score": 70},
        {"name": "Communication", "score": 78},
    ],
    "resume_summary": "Placement-ready resume with capstone project experience.",
    "resume_link": "",
    "leetcode_progress": "Consistent practice with a current 8-day streak.",
    "leetcode_solved": 42,
    "leetcode_rating": 1550,
    "project_highlights": [
        "Smart attendance alert prototype",
        "Student performance tracker",
    ],
    "mentor_notes": [
        "Needs more DSA revision",
        "Strong consistency in submissions",
    ],
    "parent_notes": [
        "Keep attendance above 85%",
        "Review coding practice every weekend",
    ],
    "cgpa": 7.18,
    "backlogs": 1,
    "overall_risk": "Medium",
    "placement_probability": "Medium",
    "report_summary": "Balanced academic performance with clear opportunities to improve attendance and DSA strength.",
}


# ── Student helpers ──────────────────────────────────────────────────

def get_student_by_identifier(db: Session, identifier: str, institution_id: int | None = None):
    normalized = identifier.strip().lower()
    query = db.query(models.Student).filter(
        (models.Student.email.ilike(normalized))
        | (models.Student.student_id.ilike(identifier.strip()))
    )
    if institution_id is not None:
        query = query.filter(models.Student.institution_id == institution_id)
    return query.first()

def create_student(db: Session, student: schemas.StudentCreate, institution_id: int = 1):
    data = student.model_dump()
    db_student = models.Student(**data, institution_id=institution_id)
    db.add(db_student)
    db.commit()
    db.refresh(db_student)
    return db_student
def create_admin_student(
    db: Session,
    payload: schemas.AdminStudentCreate,
    institution_id: int = 1,
):
    email = payload.email.strip().lower()

    # ---------------------------------------------------------
    # 1. Check duplicate email
    # ---------------------------------------------------------
    existing_user = get_user_by_email(db, email)

    if existing_user is not None:
        raise ValueError(
            "A user with this email already exists."
        )

    existing_student = (
        db.query(models.Student)
        .filter(
            models.Student.email.ilike(email),
            models.Student.institution_id == institution_id,
        )
        .first()
    )

    if existing_student is not None:
        raise ValueError(
            "A student with this email already exists."
        )

    # ---------------------------------------------------------
    # 2. Generate unique Student ID
    # ---------------------------------------------------------
    last_student = (
        db.query(models.Student)
        .filter(
            models.Student.student_id.like("STU2026%")
        )
        .order_by(models.Student.id.desc())
        .first()
    )

    if last_student is not None:
        existing_id = str(last_student.student_id)

        try:
            last_number = int(existing_id[-4:])
        except ValueError:
            last_number = 0
    else:
        last_number = 0

    next_number = last_number + 1

    student_id = f"STU2026{next_number:04d}"

    # Database-level uniqueness protection
    while (
        db.query(models.Student)
        .filter(
            models.Student.student_id == student_id
        )
        .first()
        is not None
    ):
        next_number += 1
        student_id = f"STU2026{next_number:04d}"

    # Create the student record; the invitation acceptance creates its login.
    try:
        db_student = models.Student(
            student_id=student_id,
            name=payload.name.strip(),
            email=email,
            department=payload.department.strip(),
            year=payload.year,
            institution_id=institution_id,
        )

        db.add(db_student)
        db.commit()
        db.refresh(db_student)
        return db_student

    except Exception:
        db.rollback()
        raise

def get_students(db: Session, branch: str | None = None, year: int | None = None, risk: str | None = None, offset: int = 0, limit: int = 50, institution_id: int = 1):
    query = db.query(models.Student).filter(models.Student.institution_id == institution_id)

    if branch:
        query = query.filter(models.Student.department == branch)
    if year:
        query = query.filter(models.Student.year == year)

    students = query.all()

    if risk:
        risk_map = {
            r.student_id: r.overall_risk
            for r in db.query(models.RiskPrediction).all()
        }
        students = [s for s in students if risk_map.get(str(s.student_id), "Low") == risk]

    return students[offset:offset + limit]


# ── User / Auth helpers ──────────────────────────────────────────────

def get_user_by_email(db: Session, email: str):
    normalized = email.strip().lower()
    return db.query(models.User).filter(models.User.email.ilike(normalized)).first()


def get_user_by_id(db: Session, user_id: int):
    return db.query(models.User).filter(models.User.id == user_id).first()


def create_user(db: Session, payload: schemas.RegisterRequest, institution_id: int = 1) -> models.User:
    if payload.role in ("admin", "student", "super_admin"):
        raise ValueError("This role cannot be selected during account registration.")
    if get_user_by_email(db, payload.email) is not None:
        raise ValueError("A user with that email already exists.")

    user = models.User(
        email=payload.email.strip().lower(),
        password_hash=hash_password(payload.password),
        role=payload.role,
        linked_profile_id=payload.linked_profile_id,
        institution_id=institution_id,
    )
    db.add(user)
    db.commit()
    db.refresh(user)
    return user


def authenticate_user(db: Session, payload: schemas.LoginRequest) -> models.User:
    input_str = payload.email.strip()
    user = get_user_by_email(db, input_str)

    if user is None:
        # 1. Check if input matches a Student (by email, student_id, or roll_no)
        student = db.query(models.Student).filter(
            (models.Student.email.ilike(input_str)) |
            (models.Student.student_id == input_str) |
            (models.Student.roll_no.ilike(input_str))
        ).first()

        if student is not None:
            user = get_user_by_email(db, student.email)
            if user is None:
                raise LookupError("No authorized account exists for this student profile.")

        # 2. Check if parent login matches parent format (e.g. parent1001@forgr.app or parent1001)
        if input_str.lower().startswith("parent"):
            digits = "".join(filter(str.isdigit, input_str))
            if digits:
                student = db.query(models.Student).filter(
                    (models.Student.student_id == digits) | (models.Student.id == int(digits))
                ).first()
                if student is not None:
                    user_email = f"parent_{student.student_id}@forgr.app"
                    user = get_user_by_email(db, user_email)
                    if user is None:
                        raise LookupError("No authorized account exists for this parent profile.")

    if user is None:
        raise LookupError(f"No account or student profile found matching '{input_str}'.")

    recent_failures = db.query(models.LoginAuditLog).filter(
        models.LoginAuditLog.email == input_str.lower(),
        models.LoginAuditLog.success.is_(False),
        models.LoginAuditLog.created_at >= datetime.now(timezone.utc) - timedelta(minutes=15),
    ).count()
    if recent_failures >= 5:
        raise ValueError("Account temporarily locked after repeated failed sign-in attempts. Try again in 15 minutes.")

    if not verify_password(payload.password, user.password_hash):
        raise ValueError("Invalid email or password.")

    return user


def create_auth_token(db: Session, user: models.User, purpose: str, hours: int = 1) -> str:
    raw_token = secrets.token_urlsafe(32)
    db.add(models.AuthToken(
        user_id=user.id,
        token_hash=hashlib.sha256(raw_token.encode()).hexdigest(),
        purpose=purpose,
        expires_at=datetime.now(timezone.utc) + timedelta(hours=hours),
    ))
    db.commit()
    return raw_token


def create_institution_invitation(
    db: Session,
    institution_id: int,
    email: str,
    role: str,
    invited_by_user_id: int,
) -> tuple[models.InstitutionInvitation, str]:
    normalized_email = email.strip().lower()
    db.query(models.InstitutionInvitation).filter(
        models.InstitutionInvitation.institution_id == institution_id,
        models.InstitutionInvitation.email == normalized_email,
        models.InstitutionInvitation.used_at.is_(None),
    ).update(
        {models.InstitutionInvitation.used_at: datetime.now(timezone.utc)},
        synchronize_session=False,
    )
    raw_token = secrets.token_urlsafe(32)
    invitation = models.InstitutionInvitation(
        institution_id=institution_id,
        email=normalized_email,
        role=role,
        token_hash=hashlib.sha256(raw_token.encode()).hexdigest(),
        expires_at=datetime.now(timezone.utc) + timedelta(days=7),
        invited_by_user_id=invited_by_user_id,
    )
    db.add(invitation)
    return invitation, raw_token


def store_jwt_session(db: Session, user: models.User, raw_token: str, purpose: str, expires_at: datetime) -> None:
    db.add(models.AuthToken(
        user_id=user.id,
        token_hash=hashlib.sha256(raw_token.encode()).hexdigest(),
        purpose=purpose,
        expires_at=expires_at,
    ))
    db.commit()


def is_jwt_session_active(db: Session, user_id: int, raw_token: str, purpose: str) -> bool:
    token_hash = hashlib.sha256(raw_token.encode()).hexdigest()
    return db.query(models.AuthToken).filter(
        models.AuthToken.user_id == user_id,
        models.AuthToken.token_hash == token_hash,
        models.AuthToken.purpose == purpose,
        models.AuthToken.used_at.is_(None),
        models.AuthToken.expires_at > datetime.now(timezone.utc),
    ).first() is not None


def revoke_user_jwt_sessions(db: Session, user_id: int) -> None:
    now = datetime.now(timezone.utc)
    db.query(models.AuthToken).filter(
        models.AuthToken.user_id == user_id,
        models.AuthToken.purpose.in_(("access", "refresh")),
        models.AuthToken.used_at.is_(None),
    ).update({models.AuthToken.used_at: now}, synchronize_session=False)
    db.commit()


def consume_auth_token(db: Session, raw_token: str, purpose: str) -> models.User:
    token_hash = hashlib.sha256(raw_token.encode()).hexdigest()
    token = db.query(models.AuthToken).filter(
        models.AuthToken.token_hash == token_hash,
        models.AuthToken.purpose == purpose,
        models.AuthToken.used_at.is_(None),
        models.AuthToken.expires_at > datetime.now(timezone.utc),
    ).first()
    if token is None:
        raise ValueError("The token is invalid or has expired.")
    token.used_at = datetime.now(timezone.utc)
    user = get_user_by_id(db, token.user_id)
    if user is None:
        raise ValueError("The account for this token no longer exists.")
    db.commit()
    return user


def mark_email_verified(db: Session, user: models.User) -> None:
    verification = db.query(models.EmailVerification).filter(
        models.EmailVerification.user_id == user.id
    ).first()
    if verification is None:
        verification = models.EmailVerification(user_id=user.id, verified_at=datetime.now(timezone.utc))
        db.add(verification)
    else:
        verification.verified_at = datetime.now(timezone.utc)


def record_login_attempt(
    db: Session,
    email: str,
    success: bool,
    role: str | None = None,
    detail: str | None = None,
) -> None:
    db.add(
        models.LoginAuditLog(
            email=email.strip().lower(),
            role=role,
            success=success,
            detail=detail,
        )
    )
    db.commit()


def record_edit_action(
    db: Session,
    table_name: str,
    student_id: str | None,
    user_email: str,
    action: str,
    institution_id: int = 1,
    field_changed: str | None = None,
    old_value: str | None = None,
    new_value: str | None = None,
) -> None:
    """Log a data-mutation event for audit trail (SRS FR-RB-4)."""
    db.add(
        models.EditAuditLog(
            institution_id=institution_id,
            table_name=table_name,
            student_id=student_id,
            user_email=user_email,
            action=action,
            field_changed=field_changed,
            old_value=str(old_value) if old_value is not None else None,
            new_value=str(new_value) if new_value is not None else None,
        )
    )


def seed_default_auth_users(db: Session) -> None:
    if db.query(models.User).first() is not None:
        return

    first_student = db.query(models.Student).order_by(models.Student.id).first()
    seed_password = os.getenv("FORGR_SEED_PASSWORD")
    env = os.getenv("FORGR_ENV", "development").lower()
    if not seed_password:
        if env == "production":
            raise RuntimeError("FORGR_SEED_PASSWORD must be configured in production.")
        seed_password = "forgr-test-password"

    seed_rows = [
        {
            "email": "superadmin@forgr.app",
            "password": seed_password,
            "role": "super_admin",
            "linked_profile_id": None,
        },
    ]
    if env != "production":
        seed_rows.extend([
            {
                "email": "admin@forgr.app",
                "password": seed_password,
                "role": "admin",
                "linked_profile_id": None,
            },
            {
                "email": "faculty@forgr.app",
                "password": seed_password,
                "role": "faculty",
                "linked_profile_id": None,
            },
            {
                "email": "placement@forgr.app",
                "password": seed_password,
                "role": "placement_cell",
                "linked_profile_id": None,
            },
            {
                "email": "recruiter@forgr.app",
                "password": seed_password,
                "role": "recruiter",
                "linked_profile_id": None,
            },
            {
                "email": "parent1@forgr.app",
                "password": seed_password,
                "role": "parent",
                "linked_profile_id": first_student.id if first_student is not None else None,
            },
        ])

    if first_student is not None and env != "production":
        seed_rows.append(
            {
                "email": first_student.email,
                "password": seed_password,
                "role": "student",
                "linked_profile_id": first_student.id,
            }
        )

    for row in seed_rows:
        if get_user_by_email(db, row["email"]) is None:
            db.add(
                models.User(
                    email=row["email"],
                    password_hash=hash_password(row["password"]),
                    role=row["role"],
                    linked_profile_id=row["linked_profile_id"],
                    institution_id=(
                        first_student.institution_id
                        if first_student is not None and row["role"] != "super_admin"
                        else 1
                    ),
                )
            )

    db.commit()


# ── ML Trigger Helper ─────────────────────────────────────────────

def trigger_ml_risk_evaluation(db: Session, student_id: str, institution_id: int = 1):
    """
    Executes real-time ML inference for risk prediction and updates the DB.
    """
    latest_att = (
        db.query(models.Attendance)
        .filter(
            models.Attendance.student_id == student_id,
            models.Attendance.institution_id == institution_id,
        )
        .order_by(models.Attendance.semester.desc())
        .first()
    )
    latest_acad = (
        db.query(models.Academic)
        .filter(
            models.Academic.student_id == student_id,
            models.Academic.institution_id == institution_id,
        )
        .order_by(models.Academic.semester.desc())
        .first()
    )
    skill_row = db.query(models.Skill).filter(
        models.Skill.student_id == student_id,
        models.Skill.institution_id == institution_id,
    ).first()
    portfolio_row = db.query(models.Portfolio).filter(
        models.Portfolio.student_id == student_id,
        models.Portfolio.institution_id == institution_id,
    ).first()

    att_pct = latest_att.attendance_percentage if latest_att else 80.0
    cgpa = latest_acad.cgpa if latest_acad else 7.0
    backlogs = latest_acad.backlogs if latest_acad else 0
    coding_score = skill_row.coding_score if skill_row else 150
    projects = portfolio_row.projects if portfolio_row else 1
    python = skill_row.python if skill_row else 70
    comm = skill_row.communication if skill_row else 70

    risk_level, ai_suggestion = ml_service.predict_student_risk(
        attendance_percentage=att_pct,
        cgpa=cgpa,
        backlogs=backlogs,
        coding_score=coding_score,
        projects=projects,
        python=python,
        communication=comm,
    )

    # Compute individual risk sub-flags
    backlog_risk_val = "High" if backlogs >= 2 else ("Medium" if backlogs == 1 else "Low")
    attendance_risk_val = "High" if att_pct < 65 else ("Medium" if att_pct < 75 else "Low")
    placement_risk_val = "High" if cgpa < 5.5 else ("Medium" if cgpa < 6.5 else "Low")
    # Dropout risk heuristic (SRS FR-RP-3): flagged when attendance is critically low AND multiple backlogs
    dropout_risk_val = "Low"
    if att_pct < 60 and backlogs >= 3:
        dropout_risk_val = "High"
    elif att_pct < 70 and backlogs >= 2:
        dropout_risk_val = "Medium"

    risk_row = db.query(models.RiskPrediction).filter(
        models.RiskPrediction.student_id == student_id,
        models.RiskPrediction.institution_id == institution_id,
    ).first()
    if not risk_row:
        risk_row = models.RiskPrediction(
            institution_id=institution_id,
            student_id=student_id,
            overall_risk=risk_level,
            backlog_risk=backlog_risk_val,
            dropout_risk=dropout_risk_val,
            attendance_risk=attendance_risk_val,
            placement_risk=placement_risk_val,
            ai_suggestion=ai_suggestion,
        )
        db.add(risk_row)
    else:
        risk_row.overall_risk = risk_level
        risk_row.backlog_risk = backlog_risk_val
        risk_row.dropout_risk = dropout_risk_val
        risk_row.attendance_risk = attendance_risk_val
        risk_row.placement_risk = placement_risk_val
        risk_row.ai_suggestion = ai_suggestion


def sync_student_ml_evaluations(db: Session, student_id: str, institution_id: int = 1) -> None:
    """
    Unified ML pipeline synchronization for a student:
    1. Re-evaluates ML Risk Prediction (Backlog risk, Attendance risk, Placement risk, Dropout risk, Interventions).
    2. Re-evaluates Employability & Placement Readiness (Employability Score, Placement Probability, Package LPA).
    3. Re-synchronizes StudentProfile dynamic JSON.
    """
    trigger_ml_risk_evaluation(db, student_id, institution_id)

    student = db.query(models.Student).filter(
        models.Student.student_id == student_id,
        models.Student.institution_id == institution_id,
    ).first()
    if not student:
        return

    latest_att = (
        db.query(models.Attendance)
        .filter(
            models.Attendance.student_id == student_id,
            models.Attendance.institution_id == institution_id,
        )
        .order_by(models.Attendance.semester.desc())
        .first()
    )
    latest_acad = (
        db.query(models.Academic)
        .filter(
            models.Academic.student_id == student_id,
            models.Academic.institution_id == institution_id,
        )
        .order_by(models.Academic.semester.desc())
        .first()
    )
    skill_row = db.query(models.Skill).filter(
        models.Skill.student_id == student_id,
        models.Skill.institution_id == institution_id,
    ).first()
    portfolio_row = db.query(models.Portfolio).filter(
        models.Portfolio.student_id == student_id,
        models.Portfolio.institution_id == institution_id,
    ).first()
    placement_row = db.query(models.Placement).filter(
        models.Placement.student_id == student_id,
        models.Placement.institution_id == institution_id,
    ).first()

    aptitude = placement_row.aptitude_score if placement_row else (skill_row.coding_score // 3 if skill_row and skill_row.coding_score else 70)
    resume = placement_row.resume_score if placement_row else 70
    comm = placement_row.communication_score if placement_row else (skill_row.communication if skill_row else 70)
    interview = placement_row.interview_readiness if placement_row else 70

    cgpa = latest_acad.cgpa if latest_acad else 7.0
    coding_score = skill_row.coding_score if skill_row else 150
    projects = portfolio_row.projects if portfolio_row else 1
    certs = portfolio_row.certifications if portfolio_row else 1
    gh_score = portfolio_row.github_score if portfolio_row else 60
    att_pct = latest_att.attendance_percentage if latest_att else 80.0

    emp_res = ml_service.calculate_employability_score(
        aptitude_score=aptitude,
        resume_score=resume,
        communication_score=comm,
        interview_readiness=interview,
        coding_score=coding_score,
        cgpa=cgpa,
        projects=projects,
        certifications=certs,
        github_score=gh_score,
        attendance_percentage=att_pct,
    )
    plc_res = ml_service.predict_placement(
        aptitude_score=aptitude,
        resume_score=resume,
        communication_score=comm,
        interview_readiness=interview,
    )

    emp_score = emp_res.get("employability_score", 0.0)
    plc_prob = plc_res.get("placement_probability", "Low")
    pkg_lpa = plc_res.get("estimated_package_lpa", round(max(3.0, emp_score * 0.12), 2))

    if not placement_row:
        placement_row = models.Placement(
            institution_id=institution_id,
            student_id=student_id,
            aptitude_score=aptitude,
            resume_score=resume,
            communication_score=comm,
            interview_readiness=interview,
            employability_score=emp_score,
            placement_probability=plc_prob,
            placed=False,
            package_lpa=pkg_lpa,
        )
        db.add(placement_row)
    else:
        placement_row.employability_score = emp_score
        placement_row.placement_probability = plc_prob
        placement_row.package_lpa = pkg_lpa

    prof_row = db.query(models.StudentProfile).filter(
        models.StudentProfile.student_id == student_id,
        models.StudentProfile.institution_id == institution_id,
    ).first()
    new_profile = _default_profile(db, student, institution_id)
    new_profile["placement_probability"] = plc_prob
    if prof_row:
        prof_row.profile_json = _profile_dict_to_row_data(new_profile)
    else:
        db.add(models.StudentProfile(
            institution_id=institution_id,
            student_id=student_id,
            profile_json=_profile_dict_to_row_data(new_profile),
        ))


# ── Dynamic Student Profile Builder & Synchronizer ──────────────────

def _default_profile(db: Session, student: models.Student, institution_id: int = 1) -> dict:
    profile = copy.deepcopy(DEFAULT_PROFILE_TEMPLATE)
    sid = str(student.student_id)

    profile["student_id"] = student.student_id
    profile["student_name"] = student.name
    profile["email"] = student.email
    profile["department"] = student.department
    profile["year"] = student.year

    latest_att = (
        db.query(models.Attendance)
        .filter(
            models.Attendance.student_id == sid,
            models.Attendance.institution_id == institution_id,
        )
        .order_by(models.Attendance.semester.desc())
        .first()
    )
    if latest_att:
        profile["attendance_percent"] = int(round(latest_att.attendance_percentage))

    latest_acad = (
        db.query(models.Academic)
        .filter(
            models.Academic.student_id == sid,
            models.Academic.institution_id == institution_id,
        )
        .order_by(models.Academic.semester.desc())
        .first()
    )
    if latest_acad:
        profile["cgpa"] = latest_acad.cgpa
        profile["backlogs"] = latest_acad.backlogs

    skill_row = db.query(models.Skill).filter(
        models.Skill.student_id == sid,
        models.Skill.institution_id == institution_id,
    ).first()
    if skill_row:
        profile["skills"] = [
            {"name": "Python", "score": skill_row.python},
            {"name": "Java", "score": skill_row.java},
            {"name": "SQL", "score": skill_row.sql},
            {"name": "Machine Learning", "score": skill_row.machine_learning},
            {"name": "Data Science", "score": skill_row.data_science},
            {"name": "Communication", "score": skill_row.communication},
        ]

    placement_row = db.query(models.Placement).filter(
        models.Placement.student_id == sid,
        models.Placement.institution_id == institution_id,
    ).first()
    if placement_row:
        profile["placement_probability"] = placement_row.placement_probability

    risk_row = db.query(models.RiskPrediction).filter(
        models.RiskPrediction.student_id == sid,
        models.RiskPrediction.institution_id == institution_id,
    ).first()
    if risk_row:
        profile["overall_risk"] = risk_row.overall_risk
        if risk_row.ai_suggestion:
            profile["report_summary"] = risk_row.ai_suggestion

    return profile


def _profile_row_to_dict(row: models.StudentProfile) -> dict:
    return json.loads(row.profile_json)


def _profile_dict_to_row_data(profile: dict) -> str:
    return json.dumps(profile, ensure_ascii=False)


def _get_student_or_raise(db: Session, student_id: str, institution_id: int = 1) -> models.Student:
    student = db.query(models.Student).filter(
        models.Student.student_id == student_id,
        models.Student.institution_id == institution_id,
    ).first()
    if student is None:
        raise LookupError("Student record not found.")
    return student


def get_or_create_student_profile(db: Session, student_id: str, institution_id: int = 1) -> dict:
    student = _get_student_or_raise(db, student_id, institution_id)
    row = db.query(models.StudentProfile).filter(
        models.StudentProfile.student_id == student_id,
        models.StudentProfile.institution_id == institution_id,
    ).first()

    if row is None:
        profile = _default_profile(db, student, institution_id)
        row = models.StudentProfile(
            institution_id=institution_id,
            student_id=student_id,
            profile_json=_profile_dict_to_row_data(profile),
        )
        db.add(row)
        db.commit()
        db.refresh(row)
        return profile

    profile = _profile_row_to_dict(row)
    profile.update(
        {
            "student_id": student.student_id,
            "student_name": student.name,
            "email": student.email,
            "department": student.department,
            "year": student.year,
        }
    )
    return profile


def update_student_profile(db: Session, student_id: str, payload: schemas.StudentProfileUpdate, institution_id: int = 1) -> dict:
    student = _get_student_or_raise(db, student_id, institution_id)
    current = get_or_create_student_profile(db, student_id, institution_id)
    update_data = payload.model_dump(exclude_unset=True)
    current.update(update_data)
    current.update(
        {
            "student_id": student.student_id,
            "student_name": student.name,
            "email": student.email,
            "department": student.department,
            "year": student.year,
        }
    )

    if payload.attendance_percent is not None:
        latest_att = (
            db.query(models.Attendance)
            .filter(
                models.Attendance.student_id == student_id,
                models.Attendance.institution_id == institution_id,
            )
            .order_by(models.Attendance.semester.desc())
            .first()
        )
        if latest_att:
            latest_att.attendance_percentage = float(payload.attendance_percent)
            latest_att.low_attendance = (payload.attendance_percent < 75)
        else:
            db.add(models.Attendance(
                institution_id=institution_id,
                student_id=student_id,
                semester=1,
                attendance_percentage=float(payload.attendance_percent),
                low_attendance=(payload.attendance_percent < 75)
            ))

    if payload.cgpa is not None or payload.backlogs is not None:
        latest_acad = (
            db.query(models.Academic)
            .filter(
                models.Academic.student_id == student_id,
                models.Academic.institution_id == institution_id,
            )
            .order_by(models.Academic.semester.desc())
            .first()
        )
        if latest_acad:
            if payload.cgpa is not None:
                latest_acad.cgpa = payload.cgpa
            if payload.backlogs is not None:
                latest_acad.backlogs = payload.backlogs
        else:
            db.add(models.Academic(
                institution_id=institution_id,
                student_id=student_id,
                semester=1,
                cgpa=payload.cgpa if payload.cgpa is not None else 7.0,
                sgpa=payload.cgpa if payload.cgpa is not None else 7.0,
                backlogs=payload.backlogs if payload.backlogs is not None else 0
            ))

    if payload.skills is not None:
        skill_row = db.query(models.Skill).filter(
            models.Skill.student_id == student_id,
            models.Skill.institution_id == institution_id,
        ).first()
        if not skill_row:
            skill_row = models.Skill(institution_id=institution_id, student_id=student_id)
            db.add(skill_row)

        for sk in payload.skills:
            name_lower = sk.name.lower()
            if "python" in name_lower:
                skill_row.python = sk.score
            elif "java" in name_lower:
                skill_row.java = sk.score
            elif "sql" in name_lower:
                skill_row.sql = sk.score
            elif "machine" in name_lower or "ml" in name_lower:
                skill_row.machine_learning = sk.score
            elif "data" in name_lower or "ds" in name_lower:
                skill_row.data_science = sk.score
            elif "comm" in name_lower:
                skill_row.communication = sk.score

    # Trigger ML risk prediction update
    trigger_ml_risk_evaluation(db, student_id, institution_id)

    row = db.query(models.StudentProfile).filter(
        models.StudentProfile.student_id == student_id,
        models.StudentProfile.institution_id == institution_id,
    ).first()
    if row is None:
        row = models.StudentProfile(
            institution_id=institution_id,
            student_id=student_id,
            profile_json=_profile_dict_to_row_data(current),
        )
        db.add(row)
    else:
        row.profile_json = _profile_dict_to_row_data(current)

    db.commit()
    db.refresh(row)
    return current


def build_profile_response(db: Session, student_id: str, institution_id: int = 1) -> schemas.StudentProfileResponse:
    student = _get_student_or_raise(db, student_id, institution_id)
    profile = get_or_create_student_profile(db, student_id, institution_id)
    return schemas.StudentProfileResponse(
        student_id=student.student_id,
        student_name=student.name,
        email=student.email,
        department=student.department,
        year=student.year,
        report_summary=profile.get("report_summary", "Student progress report"),
        attendance_percent=profile.get("attendance_percent", 80),
        marks=profile.get("marks", {}),
        skills=[schemas.SkillProgress(**s) for s in profile.get("skills", [])],
        resume_summary=profile.get("resume_summary", ""),
        resume_link=profile.get("resume_link", ""),
        leetcode_progress=profile.get("leetcode_progress", ""),
        leetcode_solved=profile.get("leetcode_solved", 0),
        leetcode_rating=profile.get("leetcode_rating", 0),
        project_highlights=profile.get("project_highlights", []),
        mentor_notes=profile.get("mentor_notes", []),
        parent_notes=profile.get("parent_notes", []),
        cgpa=profile.get("cgpa", 7.0),
        backlogs=profile.get("backlogs", 0),
        overall_risk=profile.get("overall_risk", "Low"),
        placement_probability=profile.get("placement_probability", "Low"),
    )


# ── Granular dataset query & update functions ────────────────────────

def get_student_academics(db: Session, student_id: str, institution_id: int = 1) -> list[models.Academic]:
    _get_student_or_raise(db, student_id, institution_id)
    return (
        db.query(models.Academic)
        .filter(
            models.Academic.student_id == student_id,
            models.Academic.institution_id == institution_id,
        )
        .order_by(models.Academic.semester)
        .all()
    )

def update_student_academics(db: Session, student_id: str, payload: schemas.AcademicUpdate, institution_id: int = 1) -> models.Academic:
    _get_student_or_raise(db, student_id, institution_id)
    sem = payload.semester or 1
    row = (
        db.query(models.Academic)
        .filter(
            models.Academic.student_id == student_id,
            models.Academic.institution_id == institution_id,
            models.Academic.semester == sem,
        )
        .first()
    )
    if not row:
        row = models.Academic(institution_id=institution_id, student_id=student_id, semester=sem, cgpa=7.0, sgpa=7.0, backlogs=0)
        db.add(row)

    update_dict = payload.model_dump(exclude_unset=True)
    for k, v in update_dict.items():
        if k != "semester" and v is not None:
            setattr(row, k, v)

    trigger_ml_risk_evaluation(db, student_id, institution_id)

    db.commit()
    db.refresh(row)
    return row


def get_student_attendance(db: Session, student_id: str, institution_id: int = 1) -> list[models.Attendance]:
    _get_student_or_raise(db, student_id, institution_id)
    return (
        db.query(models.Attendance)
        .filter(
            models.Attendance.student_id == student_id,
            models.Attendance.institution_id == institution_id,
        )
        .order_by(models.Attendance.semester)
        .all()
    )

def update_student_attendance(db: Session, student_id: str, payload: schemas.AttendanceUpdate, institution_id: int = 1) -> models.Attendance:
    _get_student_or_raise(db, student_id, institution_id)
    sem = payload.semester or 1
    row = (
        db.query(models.Attendance)
        .filter(
            models.Attendance.student_id == student_id,
            models.Attendance.institution_id == institution_id,
            models.Attendance.semester == sem,
        )
        .first()
    )
    if not row:
        row = models.Attendance(institution_id=institution_id, student_id=student_id, semester=sem, attendance_percentage=80.0)
        db.add(row)

    if payload.attendance_percentage is not None:
        row.attendance_percentage = payload.attendance_percentage
        row.low_attendance = (payload.attendance_percentage < 75.0)
    if payload.classes_attended is not None:
        row.classes_attended = payload.classes_attended
    if payload.classes_conducted is not None:
        row.classes_conducted = payload.classes_conducted

    trigger_ml_risk_evaluation(db, student_id, institution_id)

    db.commit()
    db.refresh(row)
    return row


def get_student_skills(db: Session, student_id: str, institution_id: int = 1) -> models.Skill | None:
    _get_student_or_raise(db, student_id, institution_id)
    return db.query(models.Skill).filter(
        models.Skill.student_id == student_id,
        models.Skill.institution_id == institution_id,
    ).first()

def update_student_skills(db: Session, student_id: str, payload: schemas.SkillUpdate, institution_id: int = 1) -> models.Skill:
    _get_student_or_raise(db, student_id, institution_id)
    row = db.query(models.Skill).filter(
        models.Skill.student_id == student_id,
        models.Skill.institution_id == institution_id,
    ).first()
    if not row:
        row = models.Skill(institution_id=institution_id, student_id=student_id)
        db.add(row)

    update_dict = payload.model_dump(exclude_unset=True)
    for k, v in update_dict.items():
        if v is not None:
            setattr(row, k, v)

    trigger_ml_risk_evaluation(db, student_id, institution_id)

    db.commit()
    db.refresh(row)
    return row


def get_student_placement(db: Session, student_id: str, institution_id: int = 1) -> models.Placement | None:
    _get_student_or_raise(db, student_id, institution_id)
    return db.query(models.Placement).filter(
        models.Placement.student_id == student_id,
        models.Placement.institution_id == institution_id,
    ).first()

def update_student_placement(db: Session, student_id: str, payload: schemas.PlacementUpdate, institution_id: int = 1) -> models.Placement:
    _get_student_or_raise(db, student_id, institution_id)
    row = db.query(models.Placement).filter(
        models.Placement.student_id == student_id,
        models.Placement.institution_id == institution_id,
    ).first()
    if not row:
        row = models.Placement(institution_id=institution_id, student_id=student_id)
        db.add(row)

    update_dict = payload.model_dump(exclude_unset=True)
    for k, v in update_dict.items():
        if v is not None:
            setattr(row, k, v)

    # Real-time ML prediction for employability score & placement probability
    emp_score, prob = ml_service.predict_placement_readiness(
        aptitude_score=row.aptitude_score,
        resume_score=row.resume_score,
        communication_score=row.communication_score,
        interview_readiness=row.interview_readiness,
    )
    if payload.employability_score is None:
        row.employability_score = emp_score
    if payload.placement_probability is None:
        row.placement_probability = prob

    db.commit()
    db.refresh(row)
    return row


def get_student_portfolio(db: Session, student_id: str, institution_id: int = 1) -> models.Portfolio | None:
    _get_student_or_raise(db, student_id, institution_id)
    return db.query(models.Portfolio).filter(
        models.Portfolio.student_id == student_id,
        models.Portfolio.institution_id == institution_id,
    ).first()

def update_student_portfolio(db: Session, student_id: str, payload: schemas.PortfolioUpdate, institution_id: int = 1) -> models.Portfolio:
    _get_student_or_raise(db, student_id, institution_id)
    row = db.query(models.Portfolio).filter(
        models.Portfolio.student_id == student_id,
        models.Portfolio.institution_id == institution_id,
    ).first()
    if not row:
        row = models.Portfolio(institution_id=institution_id, student_id=student_id)
        db.add(row)

    update_dict = payload.model_dump(exclude_unset=True)
    for k, v in update_dict.items():
        if v is not None:
            setattr(row, k, v)

    db.commit()
    db.refresh(row)
    return row


def get_student_risk(db: Session, student_id: str, institution_id: int = 1) -> models.RiskPrediction | None:
    _get_student_or_raise(db, student_id, institution_id)
    return db.query(models.RiskPrediction).filter(
        models.RiskPrediction.student_id == student_id,
        models.RiskPrediction.institution_id == institution_id,
    ).first()

def update_student_risk(db: Session, student_id: str, payload: schemas.RiskPredictionUpdate, institution_id: int = 1) -> models.RiskPrediction:
    _get_student_or_raise(db, student_id, institution_id)
    row = db.query(models.RiskPrediction).filter(
        models.RiskPrediction.student_id == student_id,
        models.RiskPrediction.institution_id == institution_id,
    ).first()
    if not row:
        row = models.RiskPrediction(institution_id=institution_id, student_id=student_id)
        db.add(row)

    update_dict = payload.model_dump(exclude_unset=True)
    for k, v in update_dict.items():
        if v is not None:
            setattr(row, k, v)

    db.commit()
    db.refresh(row)
    return row


# ── Dashboard aggregate builders ─────────────────────────────────────

def build_student_dashboard(db: Session, student_id: str, institution_id: int = 1) -> schemas.StudentDashboardResponse:
    student = _get_student_or_raise(db, student_id, institution_id)
    academics = get_student_academics(db, student_id, institution_id)
    skill_row = get_student_skills(db, student_id, institution_id)
    placement_row = get_student_placement(db, student_id, institution_id)
    risk_row = get_student_risk(db, student_id, institution_id)
    portfolio_row = get_student_portfolio(db, student_id, institution_id)

    latest_att = (
        db.query(models.Attendance)
        .filter(
            models.Attendance.student_id == student_id,
            models.Attendance.institution_id == institution_id,
        )
        .order_by(models.Attendance.semester.desc())
        .first()
    )

    latest_academic = academics[-1] if academics else None

    skills_list = []
    if skill_row:
        for field_name in ["python", "java", "sql", "machine_learning", "data_science", "communication"]:
            skills_list.append(schemas.SkillProgress(
                name=field_name.replace("_", " ").title(),
                score=min(getattr(skill_row, field_name, 0), 100),
            ))

    return schemas.StudentDashboardResponse(
        attendance_percent=latest_att.attendance_percentage if latest_att else 0.0,
        cgpa=latest_academic.cgpa if latest_academic else 0.0,
        backlogs=latest_academic.backlogs if latest_academic else 0,
        placement_probability=placement_row.placement_probability if placement_row else "Low",
        employability_score=placement_row.employability_score if placement_row else 0.0,
        overall_risk=risk_row.overall_risk if risk_row else "Low",
        ai_suggestion=risk_row.ai_suggestion if risk_row and risk_row.ai_suggestion else "Keep improving consistency across all areas.",
        academics_trend=[schemas.AcademicResponse.model_validate(a) for a in academics],
        skills=skills_list,
        portfolio=schemas.PortfolioResponse.model_validate(portfolio_row) if portfolio_row else None,
    )


def _build_latest_per_student(rows, student_ids, semester_attr="semester", value_attrs=None):
    """Helper: extract latest-semester values per student from a list of rows."""
    latest: dict[str, dict] = {}  # student_id -> {attr: value, ...}
    latest_sem: dict[str, int] = {}  # student_id -> latest semester number
    for row in rows:
        sid = row.student_id
        if sid not in student_ids:
            continue
        sem = getattr(row, semester_attr)
        if sid not in latest_sem or sem > latest_sem[sid]:
            latest_sem[sid] = sem
            if value_attrs:
                latest[sid] = {attr: getattr(row, attr) for attr in value_attrs}
            else:
                latest[sid] = row
    return latest


def build_admin_dashboard(db: Session, branch: str | None = None, year: int | None = None, institution_id: int = 1) -> schemas.AdminDashboardResponse:
    students = get_students(db, branch=branch, year=year, institution_id=institution_id)
    student_ids = {str(s.student_id) for s in students}

    risk_rows = db.query(models.RiskPrediction).filter(
        models.RiskPrediction.institution_id == institution_id
    ).all()
    risk_map = {r.student_id: r.overall_risk for r in risk_rows if r.student_id in student_ids}

    # Proper latest-semester attendance lookup (replaces fragile dict hack)
    att_rows = db.query(models.Attendance).filter(
        models.Attendance.institution_id == institution_id
    ).all()
    latest_att_map = _build_latest_per_student(
        att_rows, student_ids, value_attrs=["attendance_percentage"]
    )

    placement_rows = db.query(models.Placement).filter(
        models.Placement.institution_id == institution_id
    ).all()
    placement_map = {p.student_id: p for p in placement_rows if p.student_id in student_ids}

    # Proper latest-semester CGPA lookup (replaces incorrect max() logic)
    academic_rows = db.query(models.Academic).filter(
        models.Academic.institution_id == institution_id
    ).all()
    latest_acad_map = _build_latest_per_student(
        academic_rows, student_ids, value_attrs=["cgpa", "backlogs"]
    )

    high_risk = sum(1 for r in risk_map.values() if r == "High")
    low_attendance = sum(
        1 for sid, data in latest_att_map.items()
        if data["attendance_percentage"] < 75
    )
    placement_ready = sum(1 for p in placement_map.values() if (p.employability_score and p.employability_score >= 60) or getattr(p, "placement_probability", "") in ("Medium", "High"))

    emp_scores = [p.employability_score for p in placement_map.values() if p.employability_score is not None]
    avg_emp = round(sum(emp_scores) / len(emp_scores), 1) if emp_scores else 0.0

    att_values = [d["attendance_percentage"] for d in latest_att_map.values() if d.get("attendance_percentage") is not None]
    avg_att = round(sum(att_values) / len(att_values), 1) if att_values else 0.0

    cgpa_values = [d["cgpa"] for d in latest_acad_map.values() if d.get("cgpa") is not None]
    avg_cgpa = round(sum(cgpa_values) / len(cgpa_values), 2) if cgpa_values else 0.0

    risk_counter = Counter(risk_map.values())
    risk_distribution = [
        schemas.RiskDistributionItem(level=lvl, students=risk_counter.get(lvl, 0))
        for lvl in ["Low", "Medium", "High"]
    ]

    alerts = []
    backlog_students = sum(
        1 for data in latest_acad_map.values()
        if data.get("backlogs", 0) > 0
    )
    if backlog_students > 0:
        alerts.append(f"{backlog_students} students have active backlogs.")
    if low_attendance > 0:
        alerts.append(f"{low_attendance} students have attendance below 75%.")
    if high_risk > 0:
        alerts.append(f"{high_risk} students flagged as high risk.")
    not_placed = sum(1 for p in placement_map.values() if not p.placed)
    if not_placed > 0:
        alerts.append(f"{not_placed} students yet to be placed.")

    student_rows = []
    for s in students:
        sid = str(s.student_id)
        emp = placement_map[sid].employability_score if sid in placement_map else None
        att_data = latest_att_map.get(sid, {})
        acad_data = latest_acad_map.get(sid, {})
        student_rows.append(schemas.StudentTableRow(
            student_id=s.student_id,
            name=s.name,
            department=s.department,
            year=s.year,
            overall_risk=risk_map.get(sid, "Low"),
            attendance_percentage=att_data.get("attendance_percentage"),
            cgpa=acad_data.get("cgpa"),
            employability_score=emp,
        ))

    return schemas.AdminDashboardResponse(
        total_students=len(students),
        high_risk_students=high_risk,
        low_attendance_students=low_attendance,
        placement_ready_students=placement_ready,
        avg_employability=avg_emp,
        avg_attendance=avg_att,
        avg_cgpa=avg_cgpa,
        risk_distribution=risk_distribution,
        alerts=alerts,
        student_rows=student_rows,
    )


def build_parent_dashboard(db: Session, student_id: str, institution_id: int = 1) -> schemas.ParentDashboardResponse:
    student = _get_student_or_raise(db, student_id, institution_id)
    academics = get_student_academics(db, student_id, institution_id)
    skill_row = get_student_skills(db, student_id, institution_id)
    risk_row = get_student_risk(db, student_id, institution_id)
    portfolio_row = get_student_portfolio(db, student_id, institution_id)

    latest_att = (
        db.query(models.Attendance)
        .filter(
            models.Attendance.student_id == student_id,
            models.Attendance.institution_id == institution_id,
        )
        .order_by(models.Attendance.semester.desc())
        .first()
    )
    latest_academic = academics[-1] if academics else None

    skills_list = []
    if skill_row:
        for field_name in ["python", "java", "sql", "machine_learning", "data_science", "communication"]:
            skills_list.append(schemas.SkillProgress(
                name=field_name.replace("_", " ").title(),
                score=min(getattr(skill_row, field_name, 0), 100),
            ))

    recommendations = []
    if latest_att and latest_att.attendance_percentage < 85:
        recommendations.append(f"Attendance is at {latest_att.attendance_percentage}% — encourage maintaining above 85%.")
    if risk_row and risk_row.overall_risk == "High":
        recommendations.append("Student is flagged as high risk. Regular check-ins with faculty are recommended.")
    if risk_row and getattr(risk_row, "dropout_risk", "Low") in ("Medium", "High"):
        recommendations.append("⚠️ Dropout risk detected. Immediate intervention recommended.")
    if risk_row and risk_row.ai_suggestion:
        recommendations.append(risk_row.ai_suggestion)
    if not recommendations:
        recommendations.append("Student is progressing well. Keep encouraging consistent study habits.")

    # Dynamic announcements based on student data rather than hardcoded strings
    announcements = []
    if latest_academic and latest_academic.backlogs > 0:
        announcements.append(f"{student.name} has {latest_academic.backlogs} active backlog(s) — remedial sessions are available.")
    if latest_att and latest_att.attendance_percentage < 75:
        announcements.append(f"Attendance is below 75% — detention risk per institution policy.")
    if not announcements:
        announcements.append("No urgent alerts. Continue monitoring academic progress.")

    return schemas.ParentDashboardResponse(
        child_name=student.name,
        branch=student.department,
        year=student.year,
        attendance_percent=latest_att.attendance_percentage if latest_att else 0.0,
        current_cgpa=latest_academic.cgpa if latest_academic else 0.0,
        risk_level=risk_row.overall_risk if risk_row else "Low",
        announcements=announcements,
        recommendations=recommendations,
        academics_trend=[schemas.AcademicResponse.model_validate(a) for a in academics],
        skills=skills_list,
        portfolio=schemas.PortfolioResponse.model_validate(portfolio_row) if portfolio_row else None,
    )


def build_faculty_dashboard(db: Session, branch: str | None = None, year: int | None = None, institution_id: int = 1) -> schemas.FacultyDashboardResponse:
    students = get_students(db, branch=branch, year=year, institution_id=institution_id)
    student_ids = {str(s.student_id) for s in students}

    risk_map = {
        r.student_id: r.overall_risk
        for r in db.query(models.RiskPrediction).filter(
            models.RiskPrediction.institution_id == institution_id
        ).all()
        if r.student_id in student_ids
    }

    # Proper latest-semester lookup for CGPA and backlogs
    academic_rows = db.query(models.Academic).filter(
        models.Academic.institution_id == institution_id
    ).all()
    latest_acad_map = _build_latest_per_student(
        academic_rows, student_ids, value_attrs=["cgpa", "backlogs"]
    )
    latest_cgpa = {sid: data["cgpa"] for sid, data in latest_acad_map.items()}
    latest_backlogs = {sid: data["backlogs"] for sid, data in latest_acad_map.items()}

    # Proper latest-semester attendance lookup
    att_rows = db.query(models.Attendance).filter(
        models.Attendance.institution_id == institution_id
    ).all()
    latest_att_data = _build_latest_per_student(
        att_rows, student_ids, value_attrs=["attendance_percentage"]
    )
    latest_att = {sid: data["attendance_percentage"] for sid, data in latest_att_data.items()}

    # Attendance trend: avg attendance per semester
    sem_att: dict[int, list[float]] = {}
    for a in att_rows:
        if a.student_id in student_ids:
            sem_att.setdefault(a.semester, []).append(a.attendance_percentage)
    attendance_trend = [
        {"semester": f"Sem {sem}", "avg_attendance": round(sum(vals) / len(vals), 1)}
        for sem, vals in sorted(sem_att.items())
    ]

    # Skill averages
    skill_rows = db.query(models.Skill).filter(
        models.Skill.institution_id == institution_id
    ).all()
    skill_sums = {"python": 0, "java": 0, "sql": 0, "machine_learning": 0, "data_science": 0, "communication": 0}
    skill_count = 0
    for sk in skill_rows:
        if sk.student_id in student_ids:
            skill_count += 1
            for k in skill_sums:
                skill_sums[k] += getattr(sk, k, 0)
    skill_averages = {k.replace("_", " ").title(): round(v / max(skill_count, 1), 1) for k, v in skill_sums.items()}

    cgpa_vals = [v for v in latest_cgpa.values()]
    avg_cgpa = round(sum(cgpa_vals) / max(len(cgpa_vals), 1), 2)
    low_att_count = sum(1 for v in latest_att.values() if v < 75)
    high_risk_count = sum(1 for v in risk_map.values() if v == "High")

    faculty_rows = []
    for s in students:
        sid = str(s.student_id)
        faculty_rows.append(schemas.FacultyStudentRow(
            student_id=s.student_id,
            name=s.name,
            department=s.department,
            year=s.year,
            section=s.section,
            cgpa=latest_cgpa.get(sid),
            attendance_percentage=latest_att.get(sid),
            overall_risk=risk_map.get(sid, "Low"),
            backlogs=latest_backlogs.get(sid, 0),
        ))

    return schemas.FacultyDashboardResponse(
        total_students=len(students),
        avg_cgpa=avg_cgpa,
        low_attendance_count=low_att_count,
        high_risk_count=high_risk_count,
        students=faculty_rows,
        attendance_trend=attendance_trend,
        skill_averages=skill_averages,
    )


def build_placement_dashboard(db: Session, branch: str | None = None, year: int | None = None, institution_id: int = 1) -> schemas.PlacementDashboardResponse:
    students = get_students(db, branch=branch, year=year, institution_id=institution_id)
    student_ids = {str(s.student_id) for s in students}
    student_map = {str(s.student_id): s for s in students}

    placement_rows = db.query(models.Placement).filter(
        models.Placement.institution_id == institution_id
    ).all()
    skill_rows = db.query(models.Skill).filter(
        models.Skill.institution_id == institution_id
    ).all()
    skill_map = {sk.student_id: sk for sk in skill_rows}

    candidates = []
    placed_count = 0
    emp_scores = []
    packages = []
    prob_counter: Counter = Counter()
    bands = {"0-30": 0, "30-50": 0, "50-70": 0, "70-100": 0}

    for p in placement_rows:
        if p.student_id not in student_ids:
            continue
        s = student_map[p.student_id]
        sk = skill_map.get(p.student_id)

        candidates.append(schemas.PlacementCandidateRow(
            student_id=p.student_id,
            name=s.name,
            department=s.department,
            year=s.year,
            aptitude_score=p.aptitude_score,
            resume_score=p.resume_score,
            communication_score=p.communication_score,
            interview_readiness=p.interview_readiness,
            employability_score=p.employability_score,
            placement_probability=p.placement_probability,
            placed=p.placed,
            package_lpa=p.package_lpa,
            coding_score=sk.coding_score if sk else 0,
        ))

        emp_scores.append(p.employability_score)
        prob_counter[p.placement_probability] += 1
        if p.placed:
            placed_count += 1
            if p.package_lpa > 0:
                packages.append(p.package_lpa)

        score = p.employability_score
        if score < 30:
            bands["0-30"] += 1
        elif score < 50:
            bands["30-50"] += 1
        elif score < 70:
            bands["50-70"] += 1
        else:
            bands["70-100"] += 1

    candidates.sort(key=lambda c: c.employability_score, reverse=True)

    return schemas.PlacementDashboardResponse(
        total_candidates=len(candidates),
        placed_count=placed_count,
        avg_employability=round(sum(emp_scores) / max(len(emp_scores), 1), 1),
        avg_package=round(sum(packages) / max(len(packages), 1), 2) if packages else 0.0,
        candidates=candidates,
        probability_distribution=[
            schemas.RiskDistributionItem(level=lvl, students=prob_counter.get(lvl, 0))
            for lvl in ["Low", "Medium", "High"]
        ],
        score_bands=[{"band": k, "count": v} for k, v in bands.items()],
    )


def build_recruiter_dashboard(db: Session, branch: str | None = None, min_cgpa: float | None = None, min_employability: float | None = None, institution_id: int = 1) -> schemas.RecruiterDashboardResponse:
    students = get_students(db, branch=branch, institution_id=institution_id)
    student_ids = {str(s.student_id) for s in students}
    student_map = {str(s.student_id): s for s in students}

    placement_rows = db.query(models.Placement).filter(
        models.Placement.institution_id == institution_id
    ).all()
    placement_map = {p.student_id: p for p in placement_rows if p.student_id in student_ids}

    skill_rows = db.query(models.Skill).filter(
        models.Skill.institution_id == institution_id
    ).all()
    skill_map = {sk.student_id: sk for sk in skill_rows if sk.student_id in student_ids}

    portfolio_rows = db.query(models.Portfolio).filter(
        models.Portfolio.institution_id == institution_id
    ).all()
    portfolio_map = {po.student_id: po for po in portfolio_rows if po.student_id in student_ids}

    # Proper latest-semester CGPA lookup
    academic_rows = db.query(models.Academic).filter(
        models.Academic.institution_id == institution_id
    ).all()
    latest_acad_map = _build_latest_per_student(
        academic_rows, student_ids, value_attrs=["cgpa"]
    )
    latest_cgpa = {sid: data["cgpa"] for sid, data in latest_acad_map.items()}

    candidates = []
    cgpa_vals = []
    emp_vals = []
    skill_totals = {"Python": 0, "Java": 0, "Sql": 0, "Machine Learning": 0, "Data Science": 0, "Communication": 0}
    skill_count = 0

    for sid in student_ids:
        s = student_map[sid]
        p = placement_map.get(sid)
        sk = skill_map.get(sid)
        po = portfolio_map.get(sid)
        cgpa = latest_cgpa.get(sid, 0.0)

        if min_cgpa and cgpa < min_cgpa:
            continue
        emp = p.employability_score if p else 0.0
        if min_employability and emp < min_employability:
            continue

        skills_dict = {}
        if sk:
            skill_count += 1
            for field_name in ["python", "java", "sql", "machine_learning", "data_science", "communication"]:
                label = field_name.replace("_", " ").title()
                val = getattr(sk, field_name, 0)
                skills_dict[label] = val
                skill_totals[label] += val

        candidates.append(schemas.RecruiterCandidateRow(
            student_id=sid,
            name=s.name,
            department=s.department,
            year=s.year,
            cgpa=cgpa,
            employability_score=emp,
            coding_score=sk.coding_score if sk else 0,
            projects=po.projects if po else 0,
            certifications=po.certifications if po else 0,
            github_score=po.github_score if po else 0,
            placement_probability=p.placement_probability if p else "Low",
            skills=skills_dict,
        ))

        cgpa_vals.append(cgpa)
        emp_vals.append(emp)

    candidates.sort(key=lambda c: c.employability_score, reverse=True)
    top_skills = {k: round(v / max(skill_count, 1), 1) for k, v in skill_totals.items()}

    return schemas.RecruiterDashboardResponse(
        total_candidates=len(candidates),
        avg_cgpa=round(sum(cgpa_vals) / max(len(cgpa_vals), 1), 2),
        avg_employability=round(sum(emp_vals) / max(len(emp_vals), 1), 1),
        top_skills=top_skills,
        candidates=candidates,
    )


# ── Audit Logs & Import History ──────────────────────────────────────

def get_audit_logs(
    db: Session,
    institution_id: int = 1,
    limit: int = 100,
    offset: int = 0,
    action: str | None = None,
    table_name: str | None = None,
    search: str | None = None,
) -> list[models.EditAuditLog]:
    query = db.query(models.EditAuditLog).filter(
        models.EditAuditLog.institution_id == institution_id
    )
    if action and action != "all":
        query = query.filter(models.EditAuditLog.action == action)
    if table_name and table_name != "all":
        query = query.filter(models.EditAuditLog.table_name == table_name)
    if search:
        s = f"%{search.strip()}%"
        query = query.filter(
            (models.EditAuditLog.user_email.ilike(s)) |
            (models.EditAuditLog.student_id.ilike(s)) |
            (models.EditAuditLog.field_changed.ilike(s))
        )
    return query.order_by(models.EditAuditLog.created_at.desc()).offset(offset).limit(limit).all()


def get_import_history(
    db: Session,
    institution_id: int = 1,
    limit: int = 50,
    offset: int = 0,
) -> list[models.ImportHistory]:
    return db.query(models.ImportHistory).filter(
        models.ImportHistory.institution_id == institution_id
    ).order_by(models.ImportHistory.created_at.desc()).offset(offset).limit(limit).all()


def create_import_history_record(
    db: Session,
    import_batch_id: str,
    admin_email: str,
    institution_id: int,
    dataset_type: str,
    import_mode: str,
    file_name: str,
    total_rows: int = 0,
    inserted_rows: int = 0,
    updated_rows: int = 0,
    skipped_rows: int = 0,
    failed_rows: int = 0,
    status: str = "Completed",
    error_log_json: str | None = None,
) -> models.ImportHistory:
    record = models.ImportHistory(
        import_batch_id=import_batch_id,
        institution_id=institution_id,
        admin_email=admin_email,
        dataset_type=dataset_type,
        import_mode=import_mode,
        file_name=file_name,
        total_rows=total_rows,
        inserted_rows=inserted_rows,
        updated_rows=updated_rows,
        skipped_rows=skipped_rows,
        failed_rows=failed_rows,
        status=status,
        error_log_json=error_log_json,
    )
    db.add(record)
    db.commit()
    db.refresh(record)
    return record

