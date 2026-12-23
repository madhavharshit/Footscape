const {test} = require('node:test');
const assert = require('node:assert/strict');
const {teamMvp, mvpSide} = require('../utils/potm.mjs');
const {serializeFixture} = require('../utils/fixture');
const Fixture = require('../models/Fixture');
const Membership = require('../models/Membership');
const router = require('../routes/fixtureRoutes');
const {Types} = require('mongoose');

test('only the opposite team wins after POTM, with no arbitrary tie break', () => {
  const match = {status:'completed', teams:{A:['a','b'],B:['c','d']},
    potm:{counts:{a:2},closesAt:new Date(1000)},mvp:{counts:{b:4,c:1},closesAt:new Date(1000)}};
  assert.equal(teamMvp(match,0),null);
  assert.equal(teamMvp(match,2000),'c');
  match.mvp.counts.d=1;
  assert.equal(teamMvp(match,2000),null);
  match.potm.counts.d=2;
  assert.equal(mvpSide(match,2000),null);
  match.potm.winnerId='d';
  assert.equal(teamMvp(match,2000),'b');
});

test('independent votes and final picks are enforced on the server', async t => {
  const [a,b,c,d,e,host,admin,viewer] = Array.from({length:8},()=>new Types.ObjectId().toString());
  const f = new Fixture({community:new Types.ObjectId(),createdBy:host,teams:{A:[a,b],B:[c,d,e]},
    status:'completed',endedAt:new Date(),__v:0});
  t.mock.method(Fixture,'findById',async()=>f);
  t.mock.method(Membership,'findOne',async ({user})=>({role:user===host?'moderator':user===admin?'admin':'member'}));
  t.mock.method(Fixture,'findOneAndUpdate',async (query,change)=>{
    assert.equal(query.__v,f.__v);
    f.set(change.$set); f.__v++; return f;
  });
  async function send(path,user,playerId) {
    const handler=router.stack.find(r=>r.route?.path==='/:fixtureId/'+path).route.stack[0].handle;
    const res={code:200,status(n){this.code=n;return this},json(data){this.body=data}};
    await handler({app:{get:()=>null},params:{fixtureId:f.id},body:{playerId,revision:f.__v},user:{_id:user}},res);
    return res.code;
  }
  assert.equal(await send('mvp',viewer,b),403);
  assert.equal(await send('mvp',a,c),403);
  assert.equal(await send('mvp',a,a),400);
  assert.equal(await send('potm',viewer,c),200);
  assert.equal(await send('potm',c,b),200);
  assert.equal(await send('mvp',c,d),200);
  assert.equal(await send('mvp',c,e),200);
  assert.equal(f.mvpBallots.length,1);
  assert.equal(f.ballots.length,2);
  assert.equal(await send('mvp/final',admin,d),409);
  assert.equal(await send('potm/final',b,a),403);
  assert.equal(await send('potm/final',host,a),200);
  assert.equal(await send('mvp',a,b),403);
  assert.equal(await send('mvp',d,c),200);
  assert.equal(await send('mvp/final',admin,b),409);
  assert.equal(await send('mvp/final',admin,d),200);
  assert.equal(await send('mvp',c,e),409);
  const result=serializeFixture(f);
  assert.equal(teamMvp(result,Date.now()),d);
  assert.equal(result.mvpBallots,undefined);
});
