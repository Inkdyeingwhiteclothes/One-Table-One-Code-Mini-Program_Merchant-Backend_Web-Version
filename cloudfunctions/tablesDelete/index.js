const cloud = require("wx-server-sdk");

cloud.init({
  env: cloud.DYNAMIC_CURRENT_ENV,
});

const db = cloud.database();

function safeString(v) {
  return v === undefined || v === null ? "" : String(v);
}

exports.main = async (event = {}) => {
  try {
    const tableNo = safeString(event.tableNo).trim();
    if (!tableNo) return { success: false, errorMessage: "缺少 tableNo" };

    const res = await db.collection("tables").where({ tableNo }).limit(1).get();
    const row = res && res.data ? res.data[0] : null;

    if (!row || !row._id) {
      return { success: true, action: "not_found_table", tableNo };
    }

    // 尝试删除云存储文件（qrCodeFileId）
    const fileId = row.qrCodeFileId;
    if (fileId) {
      try {
        await cloud.deleteFile({ fileList: [fileId] });
      } catch (e) {
        // 忽略文件删除失败（避免导致整体验证失败）
      }
    }

    await db.collection("tables").doc(row._id).remove();
    return { success: true, action: "deleted", tableNo };
  } catch (err) {
    return { success: false, errorMessage: (err && err.message) || String(err) };
  }
};

