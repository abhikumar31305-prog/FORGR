"""Add institution tenant boundary.

Revision ID: 002_add_institution_isolation
Revises: 001_initial_schema
"""

from alembic import op
import sqlalchemy as sa


revision = "002_add_institution_isolation"
down_revision = "001_initial_schema"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.create_table(
        "institutions",
        sa.Column("id", sa.Integer(), primary_key=True, index=True),
        sa.Column("name", sa.String(255), nullable=False, unique=True),
        sa.Column("code", sa.String(64), nullable=False, unique=True),
        sa.Column("is_active", sa.Boolean(), nullable=False, server_default=sa.true()),
        sa.Column(
            "created_at",
            sa.DateTime(timezone=True),
            nullable=False,
            server_default=sa.func.now(),
        ),
    )

    op.bulk_insert(
        sa.table(
            "institutions",
            sa.column("id", sa.Integer()),
            sa.column("name", sa.String()),
            sa.column("code", sa.String()),
            sa.column("is_active", sa.Boolean()),
        ),
        [{
            "id": 1,
            "name": "Default Institution",
            "code": "DEFAULT",
            "is_active": True,
        }],
    )

    with op.batch_alter_table("students", recreate="auto") as batch_op:
        batch_op.add_column(
            sa.Column(
                "institution_id",
                sa.Integer(),
                nullable=False,
                server_default="1",
            )
        )
        batch_op.create_index(
            "ix_students_institution_id",
            ["institution_id"],
            unique=False,
        )
        batch_op.create_foreign_key(
            "fk_students_institution_id",
            "institutions",
            ["institution_id"],
            ["id"],
        )

    with op.batch_alter_table("users", recreate="auto") as batch_op:
        batch_op.add_column(
            sa.Column(
                "institution_id",
                sa.Integer(),
                nullable=False,
                server_default="1",
            )
        )
        batch_op.create_index(
            "ix_users_institution_id",
            ["institution_id"],
            unique=False,
        )
        batch_op.create_foreign_key(
            "fk_users_institution_id",
            "institutions",
            ["institution_id"],
            ["id"],
        )


def downgrade() -> None:
    with op.batch_alter_table("users", recreate="auto") as batch_op:
        batch_op.drop_constraint("fk_users_institution_id", type_="foreignkey")
        batch_op.drop_index("ix_users_institution_id")
        batch_op.drop_column("institution_id")

    with op.batch_alter_table("students", recreate="auto") as batch_op:
        batch_op.drop_constraint("fk_students_institution_id", type_="foreignkey")
        batch_op.drop_index("ix_students_institution_id")
        batch_op.drop_column("institution_id")

    op.drop_table("institutions")
