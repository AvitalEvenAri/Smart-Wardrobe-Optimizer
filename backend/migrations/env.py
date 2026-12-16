from alembic import context

from backend.database import engine_for, metadata


def run():
    engine = engine_for("MIGRATION_DATABASE_URL")
    try:
        with engine.connect() as conn:
            context.configure(connection=conn, target_metadata=metadata, compare_type=True)
            with context.begin_transaction():
                context.run_migrations()
    finally:
        engine.dispose()


run()
