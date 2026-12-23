"""Scope student identifier uniqueness to institution.

Revision ID: 004_tenant_scoped_student_ids
Revises: 003_institution_operations
"""

from alembic import op
import sqlalchemy as sa


revision = "004_tenant_scoped_student_ids"
down_revision = "003_institution_operations"
branch_labels = None
depends_on = None


def upgrade() -> None:
    with op.batch_alter_table("students", recreate="auto") as batch_op:
        batch_op.drop_index("ix_students_student_id")
        batch_op.create_index("ix_students_student_id", ["student_id"], unique=False)
        batch_op.create_unique_constraint(
            "uq_student_institution_student_id",
            ["institution_id", "student_id"],
        )

    for table_name in ("academics", "attendance"):
        with op.batch_alter_table(table_name, recreate="auto") as batch_op:
            batch_op.add_column(
                sa.Column(
                    "institution_id",
                    sa.Integer(),
                    nullable=False,
                    server_default="1",
                )
            )
            batch_op.create_index(
                f"ix_{table_name}_institution_id",
                ["institution_id"],
                unique=False,
            )
            batch_op.create_foreign_key(
                f"fk_{table_name}_institution_id",
                "institutions",
                ["institution_id"],
                ["id"],
            )

    for table_name, constraint_name in (
        ("skills", "uq_skill_institution_student_id"),
        ("placements", "uq_placement_institution_student_id"),
        ("portfolios", "uq_portfolio_institution_student_id"),
        ("risk_predictions", "uq_risk_institution_student_id"),
        ("student_profiles", "uq_profile_institution_student_id"),
    ):
        with op.batch_alter_table(table_name, recreate="auto") as batch_op:
            batch_op.drop_index(f"ix_{table_name}_student_id")
            batch_op.create_index(
                f"ix_{table_name}_student_id",
                ["student_id"],
                unique=False,
            )
            batch_op.add_column(
                sa.Column(
                    "institution_id",
                    sa.Integer(),
                    nullable=False,
                    server_default="1",
                )
            )
            batch_op.create_index(
                f"ix_{table_name}_institution_id",
                ["institution_id"],
                unique=False,
            )
            batch_op.create_foreign_key(
                f"fk_{table_name}_institution_id",
                "institutions",
                ["institution_id"],
                ["id"],
            )
            batch_op.create_unique_constraint(
                constraint_name,
                ["institution_id", "student_id"],
            )


def downgrade() -> None:
    for table_name, constraint_name in (
        ("skills", "uq_skill_institution_student_id"),
        ("placements", "uq_placement_institution_student_id"),
        ("portfolios", "uq_portfolio_institution_student_id"),
        ("risk_predictions", "uq_risk_institution_student_id"),
        ("student_profiles", "uq_profile_institution_student_id"),
    ):
        with op.batch_alter_table(table_name, recreate="auto") as batch_op:
            batch_op.drop_constraint(constraint_name, type_="unique")
            batch_op.drop_constraint(f"fk_{table_name}_institution_id", type_="foreignkey")
            batch_op.drop_index(f"ix_{table_name}_institution_id")
            batch_op.drop_index(f"ix_{table_name}_student_id")
            batch_op.create_index(
                f"ix_{table_name}_student_id",
                ["student_id"],
                unique=True,
            )
            batch_op.drop_column("institution_id")

    for table_name in ("academics", "attendance"):
        with op.batch_alter_table(table_name, recreate="auto") as batch_op:
            batch_op.drop_constraint(f"fk_{table_name}_institution_id", type_="foreignkey")
            batch_op.drop_index(f"ix_{table_name}_institution_id")
            batch_op.drop_column("institution_id")

    with op.batch_alter_table("students", recreate="auto") as batch_op:
        batch_op.drop_constraint(
            "uq_student_institution_student_id",
            type_="unique",
        )
        batch_op.drop_index("ix_students_student_id")
        batch_op.create_index("ix_students_student_id", ["student_id"], unique=True)
