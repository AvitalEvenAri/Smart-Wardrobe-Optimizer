"""Private styling defaults and scheduled outfits, separate from actual wears."""

import sqlalchemy as sa
from alembic import op

revision = "0004"
down_revision = "0003"
branch_labels = None
depends_on = None


def upgrade():
    op.create_table(
        "style_profiles",
        sa.Column(
            "user_id", sa.Uuid, sa.ForeignKey("users.id", ondelete="CASCADE"), primary_key=True
        ),
        sa.Column("preferences", sa.JSON, nullable=False),
    )
    op.create_table(
        "outfit_plans",
        sa.Column("user_id", sa.Uuid, primary_key=True),
        sa.Column("look_id", sa.Uuid, primary_key=True),
        sa.Column("day", sa.Date, primary_key=True),
        sa.Column("occasion", sa.String(16), nullable=False),
        sa.Column("event", sa.String(100), nullable=False),
        sa.ForeignKeyConstraint(
            ["user_id", "look_id"], ["style_looks.user_id", "style_looks.id"], ondelete="CASCADE"
        ),
    )
    for table in ("style_profiles", "outfit_plans"):
        op.execute(f"ALTER TABLE {table} ENABLE ROW LEVEL SECURITY")
        op.execute(f"""CREATE POLICY personal ON {table} USING (
        user_id=(SELECT user_id FROM sessions WHERE digest=current_setting('wardrobe.digest',true)
        AND expires_at>now()))""")


def downgrade():
    for name in ("outfit_plans", "style_profiles"):
        if op.get_bind().scalar(sa.text(f"SELECT EXISTS(SELECT FROM {name})")):
            raise RuntimeError("Refusing to drop personal data")
        op.drop_table(name)
