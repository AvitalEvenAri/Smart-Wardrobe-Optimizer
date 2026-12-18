"""Owner-scoped look preferences and confirmed wear dates."""

import sqlalchemy as sa
from alembic import op

revision = "0003"
down_revision = "0002"
branch_labels = depends_on = None


ATTRIBUTES = ["secondary_color", "pattern", "style_tag", "season", "material"]


def upgrade():
    for field in ATTRIBUTES:
        op.add_column(
            "clothing_items", sa.Column(field, sa.String(60), nullable=False, server_default="")
        )
    op.create_table(
        "style_looks",
        sa.Column(
            "user_id", sa.Uuid, sa.ForeignKey("users.id", ondelete="CASCADE"), primary_key=True
        ),
        sa.Column("id", sa.Uuid, primary_key=True),
        sa.Column("pieces", sa.ARRAY(sa.Uuid), nullable=False),
        sa.Column("saved", sa.Boolean, nullable=False, server_default=sa.false()),
        sa.Column("rating", sa.SmallInteger, nullable=False, server_default="0"),
        sa.Column("reason", sa.Text, nullable=False, server_default=""),
        sa.Column(
            "updated", sa.DateTime(timezone=True), nullable=False, server_default=sa.func.now()
        ),
    )
    op.create_table(
        "wear_events",
        sa.Column("user_id", sa.Uuid, primary_key=True),
        sa.Column("look_id", sa.Uuid, primary_key=True),
        sa.Column("day", sa.Date, primary_key=True),
        sa.Column("occasion", sa.String(16), nullable=False),
        sa.ForeignKeyConstraint(
            ["user_id", "look_id"], ["style_looks.user_id", "style_looks.id"], ondelete="CASCADE"
        ),
    )
    for table in ["style_looks", "wear_events"]:
        op.execute(f"ALTER TABLE {table} ENABLE ROW LEVEL SECURITY")
        op.execute(f"""CREATE POLICY personal ON {table} USING (
        user_id=(SELECT user_id FROM sessions WHERE digest=current_setting('wardrobe.digest',true)
        AND expires_at>now()))""")


def downgrade():
    if op.get_bind().scalar(sa.text("SELECT EXISTS(SELECT 1 FROM style_looks)")):
        raise RuntimeError("Back up styling data before downgrading")
    for field in ATTRIBUTES:
        if op.get_bind().scalar(
            sa.text(f"SELECT EXISTS(SELECT 1 FROM clothing_items WHERE {field} <> '')")
        ):
            raise RuntimeError("Back up garment attributes before downgrading")
        op.drop_column("clothing_items", field)
    op.drop_table("wear_events")
    op.drop_table("style_looks")
