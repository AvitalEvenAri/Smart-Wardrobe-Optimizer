"""One active travel checklist per account."""

import sqlalchemy as sa
from alembic import op

revision = "0005"
down_revision = "0004"
branch_labels = None
depends_on = None


def upgrade():
    op.create_table(
        "travel_plans",
        sa.Column(
            "user_id", sa.Uuid, sa.ForeignKey("users.id", ondelete="CASCADE"), primary_key=True
        ),
        sa.Column("revision", sa.Uuid, nullable=False),
        sa.Column("payload", sa.JSON, nullable=False),
    )
    op.execute("ALTER TABLE travel_plans ENABLE ROW LEVEL SECURITY")
    op.execute("""CREATE POLICY personal ON travel_plans USING (
        user_id=(SELECT user_id FROM sessions WHERE digest=current_setting('wardrobe.digest',true)
        AND expires_at>now()))""")


def downgrade():
    if op.get_bind().scalar(sa.text("SELECT EXISTS(SELECT FROM travel_plans)")):
        raise RuntimeError("Refusing to drop travel data")
    op.drop_table("travel_plans")
