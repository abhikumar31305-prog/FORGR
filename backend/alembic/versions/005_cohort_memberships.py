"""Institution-scoped cohort memberships.

Revision ID: 005_cohort_memberships
Revises: 004_tenant_scoped_student_ids
"""

from alembic import op
import sqlalchemy as sa


revision = "005_cohort_memberships"
down_revision = "004_tenant_scoped_student_ids"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.create_table(
        "cohort_memberships",
        sa.Column("id", sa.Integer(), primary_key=True, index=True),
        sa.Column("institution_id", sa.Integer(), sa.ForeignKey("institutions.id"), nullable=False, index=True),
        sa.Column("cohort_id", sa.Integer(), sa.ForeignKey("cohorts.id"), nullable=False, index=True),
        sa.Column("user_id", sa.Integer(), sa.ForeignKey("users.id"), nullable=False, index=True),
        sa.UniqueConstraint(
            "institution_id",
            "cohort_id",
            "user_id",
            name="uq_cohort_institution_user",
        ),
    )


def downgrade() -> None:
    op.drop_table("cohort_memberships")
