const cloud = require("wx-server-sdk");

cloud.init({
  env: cloud.DYNAMIC_CURRENT_ENV,
});

const db = cloud.database();

function safeString(v) {
  return v === undefined || v === null ? "" : String(v).trim();
}

function pickCategoryNo(row) {
  // 优先沿用历史常见字段 categoryID，其次 categoryId
  const fromUpper = safeString(row && row.categoryID);
  if (fromUpper) return fromUpper;
  const fromLower = safeString(row && row.categoryId);
  if (fromLower) return fromLower;
  return "";
}

exports.main = async (event = {}) => {
  try {
    const dryRun = Boolean(event.dryRun);
    const pageSize = 100;
    let skip = 0;

    let scanned = 0;
    let updated = 0;
    let skippedNoCategory = 0;
    const samples = [];

    while (true) {
      const res = await db.collection("dishes").skip(skip).limit(pageSize).get();
      const list = (res && res.data) || [];
      if (list.length === 0) break;

      scanned += list.length;

      for (const row of list) {
        const id = row && row._id;
        if (!id) continue;

        const categoryNo = pickCategoryNo(row);
        if (!categoryNo) {
          skippedNoCategory++;
          continue;
        }

        const oldUpper = safeString(row.categoryID);
        const oldLower = safeString(row.categoryId);
        const needFix = oldUpper !== categoryNo || oldLower !== categoryNo;
        if (!needFix) continue;

        if (samples.length < 20) {
          samples.push({
            _id: id,
            oldCategoryID: oldUpper,
            oldCategoryId: oldLower,
            newCategory: categoryNo,
          });
        }

        if (!dryRun) {
          await db.collection("dishes").doc(id).update({
            data: {
              categoryID: categoryNo,
              categoryId: categoryNo,
              updatedAt: db.serverDate(),
            },
          });
        }
        updated++;
      }

      skip += list.length;
      if (list.length < pageSize) break;
    }

    return {
      success: true,
      dryRun,
      scanned,
      updated,
      skippedNoCategory,
      // 仅返回前 20 条样例，避免结果过大
      samples,
    };
  } catch (err) {
    return {
      success: false,
      errorMessage: (err && err.message) || String(err),
    };
  }
};

