"""Personal wardrobes, local credentials and private item photos."""

import sqlalchemy as sa
from alembic import op

revision = "0002"
down_revision = "0001"
branch_labels = depends_on = None


def upgrade():
    op.drop_constraint("category_valid", "clothing_items")
    op.alter_column("clothing_items", "category", type_=sa.String(20))
    for column in ("weather", "formal_level", "volume"):
        op.alter_column("clothing_items", column, nullable=True)
    op.create_check_constraint(
        "category_valid",
        "clothing_items",
        "category in ('Top','Bottom','Dress','Outerwear','Footwear','Bag','Accessory','Activewear','Swimwear','Other')",
    )
    op.add_column(
        "clothing_items", sa.Column("subcategory", sa.String(60), nullable=False, server_default="")
    )
    op.add_column(
        "clothing_items",
        sa.Column("favorite", sa.Boolean, nullable=False, server_default=sa.false()),
    )
    op.add_column(
        "clothing_items",
        sa.Column("status", sa.String(16), nullable=False, server_default="available"),
    )
    op.add_column(
        "clothing_items",
        sa.Column(
            "created_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.func.now()
        ),
    )
    op.add_column("clothing_items", sa.Column("photo_version", sa.Uuid))
    op.create_check_constraint(
        "item_status", "clothing_items", "status in ('available','laundry','unavailable')"
    )
    op.create_table(
        "item_photos",
        sa.Column("user_id", sa.Uuid, primary_key=True),
        sa.Column("item_id", sa.Uuid, primary_key=True),
        sa.Column("image", sa.LargeBinary, nullable=False),
        sa.Column("thumbnail", sa.LargeBinary, nullable=False),
        sa.ForeignKeyConstraint(
            ["user_id", "item_id"],
            ["clothing_items.user_id", "clothing_items.id"],
            ondelete="CASCADE",
        ),
    )
    op.execute("ALTER TABLE item_photos ENABLE ROW LEVEL SECURITY")
    op.execute("""CREATE POLICY own_photos ON item_photos USING (
        user_id = (SELECT user_id FROM sessions WHERE digest=current_setting('wardrobe.digest',true)
        AND expires_at > now()))""")

    op.create_table(
        "accounts",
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
    # API can register a new identity, never attach a password to an existing UUID.
    # Fixed search path and qualified tables prevent resolution via a writable schema.
    op.execute("""CREATE FUNCTION public.register_wardrobe(login_name text, verifier text, language_code text)
        RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog AS $$
        DECLARE new_user uuid := gen_random_uuid();
        BEGIN
            INSERT INTO public.users(id,locale) VALUES(new_user,language_code);
            INSERT INTO public.accounts(login,user_id,password_hash) VALUES(login_name,new_user,verifier);
            RETURN new_user;
        END $$""")
    op.execute("REVOKE ALL ON FUNCTION public.register_wardrobe(text,text,text) FROM PUBLIC")
    op.execute("ALTER TABLE accounts ENABLE ROW LEVEL SECURITY")
    op.execute("""CREATE POLICY current_login ON accounts FOR SELECT USING
        (login = current_setting('wardrobe.login',true))""")
    op.execute("""CREATE POLICY issue_session ON sessions FOR INSERT WITH CHECK (
        user_id = (SELECT user_id FROM accounts WHERE login=current_setting('wardrobe.login',true))
        AND expires_at <= now() + interval '8 hours')""")


def downgrade():
    # Never silently truncate an occupied wardrobe or drop the only login credentials.
    if op.get_bind().scalar(
        sa.text("""SELECT EXISTS(SELECT 1 FROM accounts)
        OR EXISTS(SELECT 1 FROM item_photos) OR EXISTS(SELECT 1 FROM clothing_items
        WHERE category NOT IN ('Top','Bottom') OR weather IS NULL OR formal_level IS NULL
        OR volume IS NULL OR favorite OR subcategory <> '' OR status <> 'available')""")
    ):
        raise RuntimeError("Back up and migrate Phase 2 data before downgrading.")
    op.execute("DROP POLICY issue_session ON sessions")
    op.execute("DROP FUNCTION public.register_wardrobe(text,text,text)")
    op.drop_table("accounts")
    op.drop_table("item_photos")
    op.drop_constraint("item_status", "clothing_items")
    for column in ("photo_version", "created_at", "favorite", "status", "subcategory"):
        op.drop_column("clothing_items", column)
    op.drop_constraint("category_valid", "clothing_items")
    op.alter_column("clothing_items", "category", type_=sa.String(6))
    op.create_check_constraint("category_valid", "clothing_items", "category in ('Top','Bottom')")
    for column in ("weather", "formal_level", "volume"):
        op.alter_column("clothing_items", column, nullable=False)
