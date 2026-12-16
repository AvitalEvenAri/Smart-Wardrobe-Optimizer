"""Local identities, expiring sessions and owner-scoped legacy wardrobe rows."""

import sqlalchemy as sa
from alembic import op

revision = "0001"
down_revision = None
branch_labels = None
depends_on = None


def upgrade():
    op.create_table(
        "users",
        sa.Column("id", sa.Uuid, primary_key=True),
        sa.Column("locale", sa.String(2), nullable=False),
        sa.CheckConstraint("locale in ('he','en')", name="locale_supported"),
    )
    op.create_table(
        "sessions",
        sa.Column("digest", sa.String(64), primary_key=True),
        sa.Column(
            "user_id", sa.Uuid, sa.ForeignKey("users.id", ondelete="CASCADE"), nullable=False
        ),
        sa.Column("expires_at", sa.DateTime(timezone=True), nullable=False),
    )
    op.create_index("ix_sessions_user_id", "sessions", ["user_id"])
    op.create_table(
        "clothing_items",
        sa.Column(
            "user_id", sa.Uuid, sa.ForeignKey("users.id", ondelete="CASCADE"), primary_key=True
        ),
        sa.Column("id", sa.Uuid, primary_key=True),
        sa.Column("name", sa.Text, nullable=False),
        sa.Column("category", sa.String(6), nullable=False),
        sa.Column("color", sa.Text, nullable=False),
        sa.Column("weather", sa.SmallInteger, nullable=False),
        sa.Column("formal_level", sa.SmallInteger, nullable=False),
        sa.Column("volume", sa.Integer, nullable=False),
        sa.Column("preference_score", sa.Integer, nullable=False),
        sa.Column("legacy_usage_count", sa.Integer, nullable=False),
        sa.CheckConstraint(
            "weather between 1 and 5 AND formal_level between 1 and 5", name="ratings_valid"
        ),
        sa.CheckConstraint("category in ('Top','Bottom')", name="category_valid"),
        sa.CheckConstraint("volume > 0 AND legacy_usage_count >= 0", name="counts_valid"),
    )
    # Owner role performs migrations and provisions local sessions. The API must
    # connect as a separate non-owner, without superuser or BYPASSRLS privileges.
    for table in ("users", "sessions", "clothing_items"):
        op.execute(f"ALTER TABLE {table} ENABLE ROW LEVEL SECURITY")
    op.execute("""CREATE POLICY current_session ON sessions USING
        (digest = current_setting('wardrobe.digest', true) AND expires_at > now())""")
    # Derive ownership from the live, RLS-filtered session even for raw SQL.
    owner = "(SELECT user_id FROM sessions WHERE digest = current_setting('wardrobe.digest', true) AND expires_at > now())"
    op.execute(f"CREATE POLICY own_profile ON users USING (id = {owner})")
    op.execute(f"""CREATE POLICY own_items ON clothing_items
        USING (user_id = {owner}) WITH CHECK (user_id = {owner})""")


def downgrade():
    op.drop_table("clothing_items")
    op.execute("DROP POLICY own_profile ON users")
    op.drop_table("sessions")
    op.drop_table("users")
