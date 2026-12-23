"""Institution operations, cohorts, and secure invitations.

Revision ID: 003_institution_operations
Revises: 002_add_institution_isolation
"""

from alembic import op
import sqlalchemy as sa


revision = "003_institution_operations"
down_revision = "002_add_institution_isolation"
branch_labels = None
depends_on = None


def upgrade() -> None:
    with op.batch_alter_table("institutions", recreate="auto") as batch_op:
        batch_op.add_column(sa.Column("slug", sa.String(128), nullable=True))
        batch_op.add_column(sa.Column("contact_email", sa.String(255), nullable=True))
        batch_op.add_column(sa.Column("address", sa.Text(), nullable=True))
        batch_op.add_column(
            sa.Column("onboarding_status", sa.String(32), nullable=False, server_default="pending")
        )
        batch_op.create_unique_constraint("uq_institutions_slug", ["slug"])

    op.create_table(
        "cohorts",
        sa.Column("id", sa.Integer(), primary_key=True, index=True),
        sa.Column("institution_id", sa.Integer(), sa.ForeignKey("institutions.id"), nullable=False, index=True),
        sa.Column("name", sa.String(128), nullable=False),
        sa.Column("code", sa.String(64), nullable=False),
        sa.Column("department", sa.String(128), nullable=True),
        sa.Column("year", sa.Integer(), nullable=True),
        sa.Column("is_active", sa.Boolean(), nullable=False, server_default=sa.true()),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.func.now()),
        sa.UniqueConstraint("institution_id", "code", name="uq_cohort_institution_code"),
    )

    op.create_table(
        "institution_invitations",
        sa.Column("id", sa.Integer(), primary_key=True, index=True),
        sa.Column("institution_id", sa.Integer(), sa.ForeignKey("institutions.id"), nullable=False, index=True),
        sa.Column("email", sa.String(255), nullable=False, index=True),
        sa.Column("role", sa.String(32), nullable=False),
        sa.Column("token_hash", sa.String(128), nullable=False, unique=True, index=True),
        sa.Column("expires_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("used_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("invited_by_user_id", sa.Integer(), sa.ForeignKey("users.id"), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.func.now()),
    )


def downgrade() -> None:
    op.drop_table("institution_invitations")
    op.drop_table("cohorts")
    with op.batch_alter_table("institutions", recreate="auto") as batch_op:
        batch_op.drop_constraint("uq_institutions_slug", type_="unique")
        batch_op.drop_column("onboarding_status")
        batch_op.drop_column("address")
        batch_op.drop_column("contact_email")
        batch_op.drop_column("slug")
