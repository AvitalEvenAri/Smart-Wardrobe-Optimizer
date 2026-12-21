"""Optional purchase price in hundredths of the item's own currency."""

import sqlalchemy as sa
from alembic import op

revision = "0007"
down_revision = "0006"
branch_labels = None
depends_on = None


def upgrade():
    op.add_column("clothing_items", sa.Column("price_minor", sa.Integer))
    op.add_column(
        "clothing_items", sa.Column("currency", sa.String(3), nullable=False, server_default="ILS")
    )
    op.create_check_constraint(
        "price_valid",
        "clothing_items",
        "price_minor >= 0 AND currency IN ('ILS','EUR','USD','GBP')",
    )


def downgrade():
    if op.get_bind().scalar(
        sa.text(
            "SELECT EXISTS(SELECT FROM clothing_items WHERE price_minor IS NOT NULL OR currency <> 'ILS')"
        )
    ):
        raise RuntimeError("Refusing to drop purchase data")
    op.drop_constraint("price_valid", "clothing_items", type_="check")
    op.drop_column("clothing_items", "currency")
    op.drop_column("clothing_items", "price_minor")
