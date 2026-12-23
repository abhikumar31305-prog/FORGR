"""Add institution ownership to audit and import history records.

Revision ID: 007_audit_tenant_scope
Revises: 006_billing_tenant_scope
"""

from alembic import op
import sqlalchemy as sa


revision = "007_audit_tenant_scope"
down_revision = "006_billing_tenant_scope"
branch_labels = None
depends_on = None


def upgrade() -> None:
    for table_name in (
        "edit_audit_log",
        "import_history",
        "audit_log",
        "prediction_logs",
        "drift_reports",
    ):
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


def downgrade() -> None:
    for table_name in (
        "edit_audit_log",
        "import_history",
        "audit_log",
        "prediction_logs",
        "drift_reports",
    ):
        with op.batch_alter_table(table_name, recreate="auto") as batch_op:
            batch_op.drop_constraint(
                f"fk_{table_name}_institution_id",
                type_="foreignkey",
            )
            batch_op.drop_index(f"ix_{table_name}_institution_id")
            batch_op.drop_column("institution_id")
