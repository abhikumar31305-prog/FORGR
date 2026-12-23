"""Scope billing subscriptions and transactions to institutions.

Revision ID: 006_billing_tenant_scope
Revises: 005_cohort_memberships
"""

from alembic import op
import sqlalchemy as sa


revision = "006_billing_tenant_scope"
down_revision = "005_cohort_memberships"
branch_labels = None
depends_on = None


def upgrade() -> None:
    bind = op.get_bind()
    if bind.dialect.name == "postgresql":
        op.execute(
            "ALTER TABLE subscriptions DROP CONSTRAINT IF EXISTS subscriptions_admin_email_key"
        )
    op.execute("DROP INDEX IF EXISTS ix_subscriptions_admin_email")

    with op.batch_alter_table("subscriptions", recreate="auto") as batch_op:
        batch_op.add_column(
            sa.Column(
                "institution_id",
                sa.Integer(),
                nullable=False,
                server_default="1",
            )
        )
        batch_op.create_index(
            "ix_subscriptions_institution_id",
            ["institution_id"],
            unique=False,
        )
        batch_op.create_foreign_key(
            "fk_subscriptions_institution_id",
            "institutions",
            ["institution_id"],
            ["id"],
        )
        batch_op.create_unique_constraint(
            "uq_subscription_institution",
            ["institution_id"],
        )
        batch_op.create_index(
            "ix_subscriptions_admin_email",
            ["admin_email"],
            unique=False,
        )

    with op.batch_alter_table("payment_transactions", recreate="auto") as batch_op:
        batch_op.add_column(
            sa.Column(
                "institution_id",
                sa.Integer(),
                nullable=False,
                server_default="1",
            )
        )
        batch_op.create_index(
            "ix_payment_transactions_institution_id",
            ["institution_id"],
            unique=False,
        )
        batch_op.create_foreign_key(
            "fk_payment_transactions_institution_id",
            "institutions",
            ["institution_id"],
            ["id"],
        )


def downgrade() -> None:
    bind = op.get_bind()
    duplicate_admin = bind.execute(
        sa.text(
            "SELECT admin_email FROM subscriptions "
            "GROUP BY admin_email HAVING COUNT(*) > 1 LIMIT 1"
        )
    ).first()
    if duplicate_admin is not None:
        raise RuntimeError(
            "Cannot downgrade billing tenant scope because multiple "
            "institution subscriptions exist for the same admin email."
        )

    with op.batch_alter_table("payment_transactions", recreate="auto") as batch_op:
        batch_op.drop_constraint(
            "fk_payment_transactions_institution_id",
            type_="foreignkey",
        )
        batch_op.drop_index("ix_payment_transactions_institution_id")
        batch_op.drop_column("institution_id")

    with op.batch_alter_table("subscriptions", recreate="auto") as batch_op:
        batch_op.drop_constraint(
            "uq_subscription_institution",
            type_="unique",
        )
        batch_op.drop_constraint(
            "fk_subscriptions_institution_id",
            type_="foreignkey",
        )
        batch_op.drop_index("ix_subscriptions_institution_id")
        batch_op.drop_column("institution_id")
        batch_op.create_unique_constraint(
            "subscriptions_admin_email_key",
            ["admin_email"],
        )
