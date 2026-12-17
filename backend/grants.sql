-- Apply as schema owner after migrations. Create the non-owner login separately.
GRANT USAGE ON SCHEMA public TO wardrobe_app;
GRANT SELECT ON users TO wardrobe_app;
GRANT SELECT, DELETE ON sessions TO wardrobe_app;
GRANT SELECT, INSERT ON clothing_items TO wardrobe_app;
GRANT EXECUTE ON FUNCTION public.register_wardrobe(text,text,text) TO wardrobe_app;
GRANT SELECT ON accounts TO wardrobe_app;
GRANT INSERT ON sessions TO wardrobe_app;
GRANT UPDATE, DELETE ON clothing_items TO wardrobe_app;
GRANT SELECT, INSERT, UPDATE, DELETE ON item_photos TO wardrobe_app;
GRANT SELECT, INSERT, UPDATE ON style_looks TO wardrobe_app;
GRANT SELECT, INSERT, DELETE ON wear_events TO wardrobe_app;
GRANT SELECT, INSERT, UPDATE, DELETE ON style_profiles, outfit_plans TO wardrobe_app;
GRANT SELECT, INSERT, UPDATE, DELETE ON travel_plans TO wardrobe_app;
GRANT SELECT, INSERT, DELETE ON inspirations TO wardrobe_app;
