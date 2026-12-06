# -*- coding: utf-8 -*-
"""生成学生「马佳琪」的模拟考试成绩 JSON（1000 条成绩记录）。"""
import json, random, datetime as dt

random.seed(20251206)

N = 1000
OUT = r"C:\Users\gcyan\Documents\zhixue-kline\马佳琪-模拟成绩.json"

START = dt.date(2023, 9, 1)
END = dt.date(2026, 12, 4)
SPAN = (END - START).days

SUBJECTS = [
    # 名称, 满分, 主观占比, 起点得分率, 趋势(每场), 波动
    ("语文", 150, (60, 90), 74, 0.18, 6.0),
    ("数学", 150, (80, 70), 61, 0.55, 7.5),
    ("英语", 150, (55, 95), 78, 0.22, 5.0),
    ("物理", 100, (40, 60), 58, 0.40, 8.0),
    ("化学", 100, (40, 60), 65, 0.30, 7.0),
    ("生物", 100, (40, 60), 71, 0.26, 6.0),
    ("政治", 100, (30, 70), 72, 0.20, 5.5),
    ("历史", 100, (35, 65), 69, 0.30, 6.5),
    ("地理", 100, (35, 65), 66, 0.25, 6.0),
]

GRADE3 = ["第1次月考", "第2次月考", "期中考试", "第3次月考", "期末考试"]
GRADE2 = ["开学考", "第1次月考", "期中考试", "第2次月考", "第3次月考", "期末考试", "寒假期末补考"]
GRADE = ["第1次摸底考", "第2次摸底考", "第一次联考", "第一次模拟考", "第二次联考",
         "第二次模拟考", "第三次联考", "第三次模拟考", "高考适应性测试", "周测"]
# 高三特别考（按时间点插入）
SPECIAL = {
    dt.date(2026, 11, 14): "高三第一次联考",
    dt.date(2026, 11, 28): "高三第二次联考",
}
GENERIC = ["周测", "随堂测试", "单元测验", "章节检测", "综合练习"]

TAG_START = ["高一", "高二", "高三"]


def pct(k, rate):
    """取 rate 附近的整数分（按满分比例取整）。"""
    return max(0, min(100, int(round(rate + random.gauss(0, 2.2)))))


def build_paper(name, full, split, rate):
    """按得分率生成各环节（客观题 / 主观题 / 卷面），并让总分等于卷面得分。"""
    obj_full = full * split[0] // 100
    subj_full = full - obj_full
    r_obj = max(0, min(100, rate + random.gauss(0, 9)))
    r_subj = max(0, min(100, rate - (r_obj - rate) * 0.55 + random.gauss(0, 4)))
    obj = int(round(obj_full * r_obj / 100))
    subj = int(round(subj_full * r_subj / 100))
    total = obj + subj
    parts = [{"name": "客观题", "score": obj, "standard": obj_full}]
    if subj_full > 0:
        parts.append({"name": "主观题", "score": subj, "standard": subj_full})
    parts.append({"name": "卷面", "score": total, "standard": full})
    return parts, round(total / full * 100, 2)


def build_exam(date):
    grade = "高一" if date.year < 2025 else ("高二" if date.year < 2026 else "高三")
    if grade == "高一":
        pool = GRADE3
    elif grade == "高二":
        pool = GRADE2
    else:
        pool = GRADE
    title = SPECIAL.get(date) or random.choice(pool if date.month not in (7, 8) else GENERIC)
    papers, total_s, total_f = [], 0, 0
    for name, full, split, base, trend, vol in SUBJECTS:
        day_idx = (date - START).days / 365.0
        wander = random.gauss(0, 1.0)
        rate = base + trend * day_idx * 6 + wander + random.gauss(0, vol)
        if date.month in (7, 8):
            rate -= random.uniform(1.5, 4)          # 假期回落
        past = 100 - rate
        class_rank = max(1, min(52, int(1 + past * 0.52 + random.gauss(0, 3))))
        grade_rank = max(class_rank, int(1 + class_rank * random.uniform(12, 33) + random.gauss(0, 20)))
        parts, rate = build_paper(name, full, split, rate)
        total_s += parts[-1]["score"]
        total_f += full
        papers.append({
            "subjectName": name,
            "userScore": parts[-1]["score"],
            "standardScore": full,
            "classRank": class_rank,
            "gradeRank": grade_rank,
            "parts": parts,
        })
    ts = dt.datetime.combine(date, dt.time(random.choice([8, 14, 19]), random.choice([0, 30])))
    exam = {
        "examName": f"{grade}{title}",
        "examCreateDateTime": ts.strftime("%Y-%m-%d %H:%M"),
        "papers": papers,
        "total": {
            "userScore": total_s,
            "standardScore": total_f,
            "classRank": max(1, min(52, int(1 + (100 - total_s / total_f * 100) * 0.52))),
            "gradeRank": max(1, int(1 + (100 - total_s / total_f * 100) * 0.52 * random.uniform(12, 33))),
        },
    }
    return exam


# ---- 1002 场考试（其中 2 场缺考/未出分，保证 1000 场有成绩），日期落在三年多的时间轴里 ----
def sparse(d):
    """假期与周末的考试概率低一些，学期中几乎每天都能考。"""
    if d.weekday() >= 5:
        return 0.10
    if d.month in (7, 8):
        return 0.12
    if d.month == 2 and d.day < 10:
        return 0.30
    if d.month == 10 and d.day <= 7:
        return 0.35
    if d.month == 1 and d.day <= 5:
        return 0.40
    return 0.90


pool = [START + dt.timedelta(days=i) for i in range(SPAN + 1) if random.random() < sparse(START + dt.timedelta(days=i))]
random.shuffle(pool)
dates = sorted(pool[:N + 2])

# 补齐到 1000 场"有成绩"的考试：优先追加到学期内较空的日子（每天最多 2 场）
def extra_slots():
    used = {}
    for d in dates:
        used[d] = used.get(d, 0) + 1
    cands = sorted((START + dt.timedelta(days=i) for i in range(SPAN + 1)),
                   key=lambda d: (used.get(d, 0), random.random()))
    return [d for d in cands if used.get(d, 0) < 2]

need = N + 2 - len(dates)
while need > 0:
    cands = extra_slots()
    if not cands:
        break
    chunk = cands[:need]
    dates = sorted(dates + chunk)
    need = N + 2 - len(dates)
PENDING = {dates[0], dates[-1]}   # 两场缺考/未出分：papers 为空，total 为 null


def exam_record(date):
    e = build_exam(date)
    if date in PENDING:
        e["papers"] = []
        e["total"] = None
        e["status"] = "缺考/未出分"
    return e


exams = [exam_record(d) for d in dates]
records = sum(len(e["papers"]) for e in exams)      # 1000 场 × 9 科 = 9000 条单科成绩
total_records = sum(1 for e in exams if e["total"])
graded = [e for e in exams if e["papers"]]

payload = {
    "student": {
        "name": "马佳琪",
        "school": "示例中学",
        "grade": "高三",
        "clazz": "高三(2)班",
        "classSize": 52,
    },
    "user": {
        "name": "马佳琪",
        "school": "示例中学",
        "grade": "高三",
        "clazz": "高三(2)班",
    },
    "source": "模拟生成的示例数据",
    "exportedAt": dt.datetime.now().strftime("%Y-%m-%dT%H:%M:%S"),
    "summary": {
        "exams": len(graded),
        "examsAll": len(exams),
        "records": records,
        "startDate": graded[0]["examCreateDateTime"][:10],
        "endDate": graded[-1]["examCreateDateTime"][:10],
        "scoreTypes": {
            "paper": records,
            "total": total_records,
            "all": records + total_records,
        },
        "note": "共 %d 场考试有成绩，每场 9 门学科；另有 %d 场缺考/未出分" % (len(graded), len(exams) - len(graded)),
    },
    "exams": exams,
}

with open(OUT, "w", encoding="utf-8") as f:
    json.dump(payload, f, ensure_ascii=False, indent=1)

print("考试场次:", len(exams), "（有成绩 %d 场，缺考 %d 场）" % (len(graded), len(exams) - len(graded)))
print("单科成绩记录:", records, "| 总分记录:", total_records, "| 合计:", records + total_records)
print("日期范围:", graded[0]["examCreateDateTime"], "→", graded[-1]["examCreateDateTime"])
rates = [p["userScore"] / p["standardScore"] * 100 for e in graded for p in e["papers"]]
print("得分率 min/avg/max: %.1f / %.1f / %.1f" % (min(rates), sum(rates) / len(rates), max(rates)))
print("文件大小: %.1f KB" % (len(json.dumps(payload, ensure_ascii=False)) / 1024))
