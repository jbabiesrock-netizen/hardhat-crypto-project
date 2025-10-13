const { request } = require('graphql-request');
async function fetchUsers() {
  try {
    const data = await request(process.env.AAVE_SUBGRAPH_URL, `
      query {
        users(first: 10) {
          id
          borrowedReservesCount
        }
      }
    `);
    if (!data?.users) {
      console.error('No users data found in subgraph response');
      return [];
    }
    return data.users;
  } catch (error) {
    console.error('Subgraph query failed:', error);
    return [];
  }
}
