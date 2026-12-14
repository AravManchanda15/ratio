// Owner-only food search over Ratio's own data, using the app's search code.
// GET /api/food?q=sweetgreen+crispy+rice+bowl+double+chicken  Authorization: Bearer <owner key>
const {foodEndpoint}=require('../lib/food-endpoint')
module.exports=foodEndpoint(process.env)
