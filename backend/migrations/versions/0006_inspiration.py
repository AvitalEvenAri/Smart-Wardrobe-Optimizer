"""Reviewed inspiration attributes only."""

import sqlalchemy as sa
from alembic import op

revision = "0006"
down_revision = "0005"
branch_labels = None
depends_on = None


def upgrade():
    op.create_table(
        "inspirations",
        sa.Column(
            "user_id", sa.Uuid, sa.ForeignKey("users.id", ondelete="CASCADE"), primary_key=True
        ),
        sa.Column("id", sa.Uuid, primary_key=True),
        sa.Column(
            "created_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.func.now()
        ),
        sa.Column("payload", sa.JSON, nullable=False),
    )
    op.execute("ALTER TABLE inspirations ENABLE ROW LEVEL SECURITY")
    op.execute("""CREATE POLICY personal ON inspirations USING (
        user_id=(SELECT user_id FROM sessions WHERE digest=current_setting('wardrobe.digest',true)
        AND expires_at>now()))""")


def downgrade():
    if op.get_bind().scalar(sa.text("SELECT EXISTS(SELECT FROM inspirations)")):
        raise RuntimeError("Refusing to drop inspiration data")
    op.drop_table("inspirations")
