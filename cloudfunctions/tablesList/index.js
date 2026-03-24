const cloud = require("wx-server-sdk");

cloud.init({
  env: cloud.DYNAMIC_CURRENT_ENV,
});

const db = cloud.database();

exports.main = async () => {
  try {
    const result = await db.collection("tables").get();
    return {
      success: true,
      data: result.data || [],
    };
  } catch (err) {
    return {
      success: false,
      errorMessage: (err && err.message) || String(err),
    };
  }
};

