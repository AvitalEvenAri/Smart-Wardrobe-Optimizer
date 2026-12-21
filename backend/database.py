"""PostgreSQL only. Migrations and HTTP requests use different principals."""

import os

import sqlalchemy as sa
from sqlalchemy.engine import make_url

metadata = sa.MetaData()
users = sa.Table(
    "users",
    metadata,
    sa.Column("id", sa.Uuid, primary_key=True),
    sa.Column("locale", sa.String(2), nullable=False),
    sa.CheckConstraint("locale in ('he','en')", name="locale_supported"),
)
sessions = sa.Table(
    "sessions",
    metadata,
    sa.Column("digest", sa.String(64), primary_key=True),
    sa.Column("user_id", sa.ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True),
    sa.Column("expires_at", sa.DateTime(timezone=True), nullable=False),
)
items = sa.Table(
    "clothing_items",
    metadata,
    sa.Column("user_id", sa.ForeignKey("users.id", ondelete="CASCADE"), primary_key=True),
    sa.Column("id", sa.Uuid, primary_key=True),
    sa.Column("name", sa.Text, nullable=False),
    sa.Column("category", sa.String(20), nullable=False),
    sa.Column("color", sa.Text, nullable=False),
    sa.Column("weather", sa.SmallInteger),
    sa.Column("formal_level", sa.SmallInteger),
    sa.Column("volume", sa.Integer),
    sa.Column("price_minor", sa.Integer),
    sa.Column("currency", sa.String(3), nullable=False, server_default="ILS"),
    sa.CheckConstraint(
        "price_minor >= 0 AND currency IN ('ILS','EUR','USD','GBP')", name="price_valid"
    ),
    sa.Column("preference_score", sa.Integer, nullable=False),
    sa.Column("legacy_usage_count", sa.Integer, nullable=False),
    sa.CheckConstraint(
        "weather between 1 and 5 AND formal_level between 1 and 5", name="ratings_valid"
    ),
    sa.Column("subcategory", sa.String(60), nullable=False, server_default=""),
    sa.Column("secondary_color", sa.String(60), nullable=False, server_default=""),
    sa.Column("pattern", sa.String(60), nullable=False, server_default=""),
    sa.Column("style_tag", sa.String(60), nullable=False, server_default=""),
    sa.Column("season", sa.String(60), nullable=False, server_default=""),
    sa.Column("material", sa.String(60), nullable=False, server_default=""),
    sa.Column("favorite", sa.Boolean, nullable=False, server_default=sa.false()),
    sa.Column("status", sa.String(16), nullable=False, server_default="available"),
    sa.Column(
        "created_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.func.now()
    ),
    sa.Column("photo_version", sa.Uuid),
    sa.CheckConstraint("status in ('available','laundry','unavailable')", name="item_status"),
    sa.CheckConstraint(
        "category in ('Top','Bottom','Dress','Outerwear','Footwear','Bag','Accessory','Activewear','Swimwear','Other')",
        name="category_valid",
    ),
    sa.CheckConstraint("volume > 0 AND legacy_usage_count >= 0", name="counts_valid"),
)


accounts = sa.Table(
    "accounts",
    metadata,
    sa.Column("login", sa.String(64), primary_key=True),
    sa.Column(
        "user_id",
        sa.Uuid,
        sa.ForeignKey("users.id", ondelete="CASCADE"),
        nullable=False,
        unique=True,
    ),
    sa.Column("password_hash", sa.Text, nullable=False),
)

photos = sa.Table(
    "item_photos",
    metadata,
    sa.Column("user_id", sa.Uuid, primary_key=True),
    sa.Column("item_id", sa.Uuid, primary_key=True),
    sa.Column("image", sa.LargeBinary, nullable=False),
    sa.Column("thumbnail", sa.LargeBinary, nullable=False),
    sa.ForeignKeyConstraint(
        ["user_id", "item_id"], ["clothing_items.user_id", "clothing_items.id"], ondelete="CASCADE"
    ),
)


def engine_for(variable="DATABASE_URL"):
    try:
        url = make_url(os.environ[variable])
        if url.get_backend_name() != "postgresql":
            raise ValueError
        return sa.create_engine(
            url.set(drivername="postgresql+psycopg"),
            pool_pre_ping=True,
            hide_parameters=True,
            connect_args={"connect_timeout": 5},
        )
    except (KeyError, ValueError, sa.exc.ArgumentError):
        raise RuntimeError(f"Configure {variable} with a valid PostgreSQL URL.") from None


looks = sa.Table(
    "style_looks",
    metadata,
    sa.Column("user_id", sa.Uuid, sa.ForeignKey("users.id", ondelete="CASCADE"), primary_key=True),
    sa.Column("id", sa.Uuid, primary_key=True),
    sa.Column("pieces", sa.ARRAY(sa.Uuid), nullable=False),
    sa.Column("saved", sa.Boolean, nullable=False, server_default=sa.false()),
    sa.Column("rating", sa.SmallInteger, nullable=False, server_default="0"),
    sa.Column("reason", sa.Text, nullable=False, server_default=""),
    sa.Column("updated", sa.DateTime(timezone=True), nullable=False, server_default=sa.func.now()),
)
wears = sa.Table(
    "wear_events",
    metadata,
    sa.Column("user_id", sa.Uuid, primary_key=True),
    sa.Column("look_id", sa.Uuid, primary_key=True),
    sa.Column("day", sa.Date, primary_key=True),
    sa.Column("occasion", sa.String(16), nullable=False),
    sa.ForeignKeyConstraint(
        ["user_id", "look_id"], ["style_looks.user_id", "style_looks.id"], ondelete="CASCADE"
    ),
)

profiles = sa.Table(
    "style_profiles",
    metadata,
    sa.Column("user_id", sa.Uuid, sa.ForeignKey("users.id", ondelete="CASCADE"), primary_key=True),
    sa.Column("preferences", sa.JSON, nullable=False),
)
plans = sa.Table(
    "outfit_plans",
    metadata,
    sa.Column("user_id", sa.Uuid, primary_key=True),
    sa.Column("look_id", sa.Uuid, primary_key=True),
    sa.Column("day", sa.Date, primary_key=True),
    sa.Column("occasion", sa.String(16), nullable=False),
    sa.Column("event", sa.String(100), nullable=False),
    sa.ForeignKeyConstraint(
        ["user_id", "look_id"], ["style_looks.user_id", "style_looks.id"], ondelete="CASCADE"
    ),
)

trips = sa.Table(
    "travel_plans",
    metadata,
    sa.Column("user_id", sa.Uuid, sa.ForeignKey("users.id", ondelete="CASCADE"), primary_key=True),
    sa.Column("revision", sa.Uuid, nullable=False),
    sa.Column("payload", sa.JSON, nullable=False),
)

inspirations = sa.Table(
    "inspirations",
    metadata,
    sa.Column("user_id", sa.Uuid, sa.ForeignKey("users.id", ondelete="CASCADE"), primary_key=True),
    sa.Column("id", sa.Uuid, primary_key=True),
    sa.Column(
        "created_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.func.now()
    ),
    sa.Column("payload", sa.JSON, nullable=False),
)
