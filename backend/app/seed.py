"""数据库兼容迁移与 2 个模拟账号的幂等初始化。"""
from sqlalchemy import inspect, select, text
from sqlalchemy.engine import Engine
from sqlalchemy.orm import Session

from .auth import hash_password
from .database import Base, SessionLocal
from .models import Region, User

DEMO_USERS = [
    {
        "username": "xiaoming",
        "nickname": "林小明",
        "password": "123456",
        "avatar_color": "#fa541c",
        "regions": [
            # 已去城市（9）
            ("110000", "北京市", "city", "visited", "北京市", None),
            ("310000", "上海市", "city", "visited", "上海市", None),
            ("440100", "广州市", "city", "visited", "广东省", "广东省"),
            ("440300", "深圳市", "city", "visited", "广东省", "广东省"),
            ("330100", "杭州市", "city", "visited", "浙江省", "浙江省"),
            ("610100", "西安市", "city", "visited", "陕西省", "陕西省"),
            ("320100", "南京市", "city", "visited", "江苏省", "江苏省"),
            ("350200", "厦门市", "city", "visited", "福建省", "福建省"),
            ("370200", "青岛市", "city", "visited", "山东省", "山东省"),
            # 已去区县（2）
            ("110101", "东城区", "county", "visited", "北京市", "北京市"),
            ("330106", "西湖区", "county", "visited", "浙江省", "杭州市"),
            # 想去城市（8，其中 6 个与苏小红重合）
            ("510100", "成都市", "city", "wishlist", "四川省", "四川省"),
            ("540100", "拉萨市", "city", "wishlist", "西藏自治区", "西藏自治区"),
            ("530700", "丽江市", "city", "wishlist", "云南省", "云南省"),
            ("532900", "大理白族自治州", "city", "wishlist", "云南省", "云南省"),
            ("460200", "三亚市", "city", "wishlist", "海南省", "海南省"),
            ("230100", "哈尔滨市", "city", "wishlist", "黑龙江省", "黑龙江省"),
            ("650100", "乌鲁木齐市", "city", "wishlist", "新疆维吾尔自治区", "新疆维吾尔自治区"),
            ("150700", "呼伦贝尔市", "city", "wishlist", "内蒙古自治区", "内蒙古自治区"),
            # 想去区县（2，其中锦江区与苏小红重合）
            ("510104", "锦江区", "county", "wishlist", "四川省", "成都市"),
            ("530702", "古城区", "county", "wishlist", "云南省", "丽江市"),
        ],
    },
    {
        "username": "xiaohong",
        "nickname": "苏小红",
        "password": "123456",
        "avatar_color": "#722ed1",
        "regions": [
            # 已去城市（9，其中北京/上海/杭州与林小明重合）
            ("110000", "北京市", "city", "visited", "北京市", None),
            ("310000", "上海市", "city", "visited", "上海市", None),
            ("330100", "杭州市", "city", "visited", "浙江省", "浙江省"),
            ("320500", "苏州市", "city", "visited", "江苏省", "江苏省"),
            ("500000", "重庆市", "city", "visited", "重庆市", None),
            ("430100", "长沙市", "city", "visited", "湖南省", "湖南省"),
            ("420100", "武汉市", "city", "visited", "湖北省", "湖北省"),
            ("450300", "桂林市", "city", "visited", "广西壮族自治区", "广西壮族自治区"),
            ("530100", "昆明市", "city", "visited", "云南省", "云南省"),
            # 已去区县（2，其中西湖区与林小明重合）
            ("110105", "朝阳区", "county", "visited", "北京市", "北京市"),
            ("330106", "西湖区", "county", "visited", "浙江省", "杭州市"),
            # 想去城市（8，其中 6 个与林小明重合）
            ("510100", "成都市", "city", "wishlist", "四川省", "四川省"),
            ("540100", "拉萨市", "city", "wishlist", "西藏自治区", "西藏自治区"),
            ("530700", "丽江市", "city", "wishlist", "云南省", "云南省"),
            ("532900", "大理白族自治州", "city", "wishlist", "云南省", "云南省"),
            ("460200", "三亚市", "city", "wishlist", "海南省", "海南省"),
            ("230100", "哈尔滨市", "city", "wishlist", "黑龙江省", "黑龙江省"),
            ("653100", "喀什地区", "city", "wishlist", "新疆维吾尔自治区", "新疆维吾尔自治区"),
            ("654300", "阿勒泰地区", "city", "wishlist", "新疆维吾尔自治区", "新疆维吾尔自治区"),
            # 想去区县（2，其中锦江区与林小明重合）
            ("510104", "锦江区", "county", "wishlist", "四川省", "成都市"),
            ("530721", "玉龙纳西族自治县", "county", "wishlist", "云南省", "丽江市"),
        ],
    },
]


def _ensure_legacy_migration(engine: Engine) -> None:
    """兼容旧版无 user_id 的 regions / spots 表：平滑迁移现有数据给首个模拟账号。"""
    insp = inspect(engine)
    tables = set(insp.get_table_names())
    need_migrate_regions = "regions" in tables and "user_id" not in {c["name"] for c in insp.get_columns("regions")}
    need_migrate_spots = "spots" in tables and "user_id" not in {c["name"] for c in insp.get_columns("spots")}

    if not need_migrate_regions and not need_migrate_spots:
        Base.metadata.create_all(bind=engine)
        return

    # 先确保 users 和 merge_requests 表存在
    Base.metadata.create_all(bind=engine)

    # 先保证首个演示用户存在，以便承接旧的无主数据
    with Session(engine) as db:
        first = DEMO_USERS[0]
        owner = db.scalar(select(User).where(User.username == first["username"]))
        if not owner:
            owner = User(
                username=first["username"],
                nickname=first["nickname"],
                password_hash=hash_password(first["password"]),
                avatar_color=first["avatar_color"],
            )
            db.add(owner)
            db.commit()
            db.refresh(owner)
        owner_id = owner.id

    with engine.begin() as conn:
        if need_migrate_regions:
            conn.execute(text("ALTER TABLE regions RENAME TO _regions_legacy"))
            Region.__table__.create(bind=conn)
            conn.execute(
                text(
                    """
                    INSERT INTO regions (id, user_id, adcode, name, level, mode, province, parent_name, created_at)
                    SELECT id, :uid, adcode, name, level, mode, province, parent_name, created_at
                    FROM _regions_legacy
                    """
                ),
                {"uid": owner_id},
            )
            conn.execute(text("DROP TABLE _regions_legacy"))

        if need_migrate_spots:
            from .models import Spot

            conn.execute(text("ALTER TABLE spots RENAME TO _spots_legacy"))
            Spot.__table__.create(bind=conn)
            conn.execute(
                text(
                    """
                    INSERT INTO spots (id, user_id, name, lng, lat, mode, note, created_at)
                    SELECT id, :uid, name, lng, lat, mode, note, created_at
                    FROM _spots_legacy
                    """
                ),
                {"uid": owner_id},
            )
            conn.execute(text("DROP TABLE _spots_legacy"))


def seed_demo_data(db: Session) -> None:
    """幂等初始化 2 个模拟账号及其预置足迹。"""
    for spec in DEMO_USERS:
        user = db.scalar(select(User).where(User.username == spec["username"]))
        created_now = False
        if not user:
            user = User(
                username=spec["username"],
                nickname=spec["nickname"],
                password_hash=hash_password(spec["password"]),
                avatar_color=spec["avatar_color"],
            )
            db.add(user)
            db.flush()
            created_now = True

        # 检查是否已有预置足迹（兼容上面迁移先创建了 xiaoming 但还未写入预置足迹的情况）
        existing_codes = set(db.scalars(select(Region.adcode).where(Region.user_id == user.id)).all())
        if created_now or len(existing_codes) < 5:
            for adcode, name, level, mode, province, parent_name in spec["regions"]:
                if adcode in existing_codes:
                    continue
                db.add(
                    Region(
                        user_id=user.id,
                        adcode=adcode,
                        name=name,
                        level=level,
                        mode=mode,
                        province=province,
                        parent_name=parent_name,
                    )
                )
    db.commit()


def init_db_and_seed(engine: Engine) -> None:
    _ensure_legacy_migration(engine)
    with SessionLocal() as db:
        seed_demo_data(db)
