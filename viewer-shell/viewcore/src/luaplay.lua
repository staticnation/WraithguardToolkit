
------------------------------------------------------------------- Play (viewer-shell/PLAY_LUA.md)
-- Wraithguard: what Play mode adds to the prelude above. Read right after luarun.lua as one chunk,
-- so it sees its locals and puts its own functions in their place. Every one of them asks `S.play`
-- first: without a Play session (the Preview alone, the Lua check) what luarun.lua does stands.
--
-- The page (95_wg_play_lua.js) sends `play` with each frame: only the parts that changed, each
-- whole. A change a script makes is kept here at once, so that the next line reads it, and goes to
-- the page as an effect (`k` begins with `pl`). Written from OpenMW's API documentation and from
-- what its built-in scripts call; none of its code. Copyright (c) 2026 StaticNation, GPL-2.0 as
-- part of the viewer. A function, not a block: the prelude's main chunk is near Lua's 200 locals.
(function()
S.inv = {}                -- the items carried, as objects: 'inv:<owner>:<id>' -> its data
local ATTRS = { 'strength', 'intelligence', 'willpower', 'agility', 'speed', 'endurance', 'personality', 'luck' }
local SKILL_IDS, SKILL_AT, ATTR_AT = {}, {}, {}
for i, r in ipairs(STATS.Skill.records) do SKILL_IDS[i] = r.id SKILL_AT[r.id] = i end
for i, id in ipairs(ATTRS) do ATTR_AT[id] = i end
local SPEC = { 'combat', 'magic', 'stealth' }
local function low(x) return string.lower(tostring(x)) end
local function idOf(x) if type(x) == 'table' then return low(x.recordId or x.id) end return low(x) end
local function isPlayer(o) return keyOf(o) == 'player' end
local function builtin(path, dir) return string.sub(low(path or ''):gsub('\\', '/'), 1, #dir) == dir end

-- `fn(old, ...)` in place of `name` of the type tables that have it, in Play only.
local ACTORS = { types.Actor, types.NPC, types.Creature, types.Player }
local function over(tables, name, fn)
  for _, t in ipairs(tables) do
    local old = rawget(t, name)
    rawset(t, name, function(...) if S.play then return fn(old, ...) end if old then return old(...) end end)
  end
end
-- The same for what only the player has: another actor gets what it had.
local function overPlayer(tables, name, fn)
  over(tables, name, function(old, o, ...) if isPlayer(o) then return fn(o, ...) end if old then return old(o, ...) end end)
end
-- A local script may change its own object; another's, only a global (or, for the player, a menu) script.
local function mayChange(o, what)
  if current and current.ctx ~= 'global' and current.ctx ~= 'menu' and current.key ~= keyOf(o) then error(what .. ': another object can only be changed from a global script', 3) end
end

---------------------------------------------------------------- attributes, skills, the level
-- `{ {base, modifier, damage}... }` by index, as the page sends them (any actor in Play).
local function rowOf(o, kind, i)
  local a = S.actors[keyOf(o)]
  local t = a and a[kind]
  return t and t[i]
end
local function statProxy(o, kind, i, dflt)
  local k = keyOf(o)
  return setmetatable({}, {
    __index = function(_, f)
      local r = rowOf(o, kind, i)
      local base, mod, dmg = r and r[1] or dflt, r and r[2] or 0, r and r[3] or 0
      if f == 'base' then return base elseif f == 'modifier' then return mod elseif f == 'damage' then return dmg
      elseif f == 'modified' then return math.max(0, base + mod - dmg)
      elseif f == 'progress' then local p = k == 'player' and S.play and S.play.progress return p and p[i] or 0 end
    end,
    __newindex = function(_, f, v)
      mayChange(o, kind)
      v = tonumber(v)
      if not v then error(kind .. '.' .. tostring(f) .. ': a number', 2) end
      if f == 'progress' and kind == 'skills' then
        if k == 'player' and S.play and S.play.progress then S.play.progress[i] = v emit({ k = 'plProgress', i = i - 1, v = v }) end
        return
      end
      local n = ({ base = 1, modifier = 2, damage = 3 })[f]
      if not n then error('cannot set ' .. tostring(f), 2) end
      local a = actor(o)
      a[kind] = a[kind] or {}
      a[kind][i] = a[kind][i] or { dflt, 0, 0 }
      a[kind][i][n] = v
      emit({ k = 'plStat', key = k, kind = kind, i = i - 1, f = f, v = v })
    end,
  })
end
local stats = types.Actor.stats
for i, id in ipairs(ATTRS) do
  local old = stats.attributes[id]
  stats.attributes[id] = function(o) if S.play then return statProxy(o, 'attributes', i, 50) end return old(o) end
end
for id, i in pairs(SKILL_AT) do
  local old = stats.skills[id]
  stats.skills[id] = function(o) if S.play then return statProxy(o, 'skills', i, 30) end return old and old(o) end
end
-- What the next level has counted, by attribute or specialization.
local function counts(field, at)
  return setmetatable({}, {
    __index = function(_, n) local i = at[n] return i and (S.play[field] or {})[i] or 0 end,
    __newindex = function(_, n, v)
      local i = at[n]
      if not i then error('no ' .. tostring(n), 2) end
      S.play[field] = S.play[field] or {}
      S.play[field][i] = tonumber(v) or 0
      emit({ k = 'plCount', what = field, i = i - 1, v = tonumber(v) or 0 })
    end,
  })
end
local SPEC_AT = { combat = 1, magic = 2, stealth = 3 }
do
  local old = stats.level
  stats.level = function(o)
    if not S.play then return old(o) end
    if not isPlayer(o) then local a = S.actors[keyOf(o)] return { current = a and a.level or 1, progress = 0 } end
    return setmetatable({}, {
      __index = function(_, f)
        if f == 'current' then return S.play.level or 1 elseif f == 'progress' then return S.play.levelProgress or 0
        elseif f == 'skillIncreasesForAttribute' then return counts('attrCount', ATTR_AT)
        elseif f == 'skillIncreasesForSpecialization' then return counts('specCount', SPEC_AT) end
      end,
      __newindex = function(_, f, v)
        mayChange(o, 'level')
        v = tonumber(v) or 0
        if f == 'current' then S.play.level = v elseif f == 'progress' then S.play.levelProgress = v else error('cannot set ' .. tostring(f), 2) end
        emit({ k = 'plLevel', f = f, v = v })
      end,
    })
  end
  stats.reputation = function(o)
    return setmetatable({}, { __index = function(_, f) if f == 'current' then return S.play and isPlayer(o) and S.play.reputation or 0 end end,
      __newindex = function(_, f, v) if f == 'current' and S.play and isPlayer(o) then mayChange(o, 'reputation') S.play.reputation = v emit({ k = 'plLevel', f = 'reputation', v = v }) end end })
  end
end

---------------------------------------------------------------- who the player is
do
  local function playerRecord()
    local p = S.play
    return { id = 'player', recordType = 'NPC_', name = p.name or '', race = p.race or '', class = p.class or '', isMale = p.male ~= false, head = p.head or '', hair = p.hair or '',
      model = '', bloodType = 0, isEssential = true, isAutocalc = false, isRespawning = false, isPersistent = true, baseGold = 0, baseDisposition = 0,
      primaryFactionRank = 0, servicesOffered = {}, travelDestinations = {} }
  end
  for _, t in ipairs({ types.NPC, types.Player }) do
    local old, oldList = t.record, t.records
    t.record = function(o)
      if S.play and (isPlayer(o) or (type(o) == 'string' and low(o) == 'player')) then return playerRecord() end
      return old(o)
    end
    t.records = setmetatable({}, { __index = function(_, k) if S.play and type(k) == 'string' and low(k) == 'player' then return playerRecord() end return oldList[k] end })
  end
  -- The player's class as the page has it: a custom one is no record of the load order.
  local C = types.NPC.classes
  local list, one = C.records, C.record
  local function own(id)
    local c = S.play and S.play.classRec
    if not c or type(id) ~= 'string' or low(id) ~= low(c.id) then return nil end
    local function names(l) local out = {} for _, i in ipairs(l or {}) do out[#out + 1] = SKILL_IDS[i + 1] end return out end
    local attributes = {}
    for _, i in ipairs(c.attrs or {}) do attributes[#attributes + 1] = ATTRS[i + 1] end
    return { id = c.id, name = c.name or c.id, description = c.text or '', isPlayable = true, attributes = attributes,
      majorSkills = names(c.major), minorSkills = names(c.minor), specialization = SPEC[(tonumber(c.spec) or 0) + 1] or 'combat' }
  end
  C.records = setmetatable({}, { __index = function(_, id) return own(id) or list[id] end })
  C.record = function(id) if type(id) == 'table' then id = id.id end return own(id) or one(id) end
end
overPlayer(ACTORS, 'getEncumbrance', function() return S.play.burden or 0 end)
overPlayer(ACTORS, 'getCapacity', function() return S.play.capacity or 0 end)
overPlayer(ACTORS, 'getWalkSpeed', function() return S.play.walk or 0 end)
overPlayer(ACTORS, 'getRunSpeed', function() return S.play.run or 0 end)
overPlayer(ACTORS, 'getCurrentSpeed', function() return S.play.pace or 0 end)
overPlayer(ACTORS, 'isSwimming', function() return S.play.swimming == true end)
overPlayer(ACTORS, 'isOnGround', function() return S.play.ground ~= false end)
overPlayer(ACTORS, 'canMove', function(o) return not actor(o).dead and not S.play.stuck end)
overPlayer(ACTORS, 'getKnockedDown', function() return S.play.down == true end)
overPlayer(ACTORS, 'setKnockedDown', function(o, on) mayChange(o, 'setKnockedDown') S.play.down = on == true emit({ k = 'plDown', on = on == true }) end)
overPlayer({ types.Player }, 'isCharGenFinished', function() return S.play.chargen ~= true end)
overPlayer({ types.Player }, 'getCrimeLevel', function() return S.play.crime or 0 end)
overPlayer({ types.Player }, 'setCrimeLevel', function(_, v)
  needGlobal('setCrimeLevel')
  S.play.crime = math.max(0, floor(tonumber(v) or 0))
  emit({ k = 'plCrime', v = S.play.crime })
end)
overPlayer({ types.Player }, 'getBirthSign', function() return S.play.sign or '' end)
overPlayer({ types.Player }, 'setBirthSign', function(_, r) needGlobal('setBirthSign') S.play.sign = r ~= nil and idOf(r) or '' emit({ k = 'plSign', id = S.play.sign }) end)
do
  local old = types.Player.addTopic
  types.Player.addTopic = function(o, id) old(o, id) if S.play then emit({ k = 'plTopic', id = low(id) }) end end
end
-- The factions: `{id: [rank from 1, reputation, expelled]}`.
do
  local function mine(f) S.play.factions = S.play.factions or {} local id = idOf(f) return S.play.factions[id], id end
  local function put(id, m) S.play.factions[id] = m emit({ k = 'plFaction', id = id, rank = m and m[1] or 0, rep = m and m[2] or 0, out = m ~= nil and m[3] == true }) end
  local T = { types.NPC, types.Player }
  overPlayer(T, 'getFactions', function() local l = {} for id, m in pairs(S.play.factions or {}) do if (m[1] or 0) > 0 then l[#l + 1] = id end end table.sort(l) return l end)
  overPlayer(T, 'getFactionRank', function(_, f) local m = mine(f) return m and m[1] or 0 end)
  overPlayer(T, 'setFactionRank', function(o, f, r)
    mayChange(o, 'setFactionRank')
    local m, id = mine(f)
    if not m or (m[1] or 0) < 1 then error('the actor is not a member of ' .. id, 2) end
    put(id, { math.max(1, math.min(10, floor(tonumber(r) or 1))), m[2] or 0, m[3] == true })
  end)
  -- Rank 0 for the player is leaving the faction.
  overPlayer(T, 'modifyFactionRank', function(o, f, d)
    mayChange(o, 'modifyFactionRank')
    local m, id = mine(f)
    if not m or (m[1] or 0) < 1 then return end
    put(id, { math.max(0, math.min(10, m[1] + floor(tonumber(d) or 0))), m[2] or 0, m[3] == true })
  end)
  overPlayer(T, 'joinFaction', function(o, f) mayChange(o, 'joinFaction') local m, id = mine(f) if not m or (m[1] or 0) < 1 then put(id, { 1, m and m[2] or 0, m ~= nil and m[3] == true }) end end)
  overPlayer(T, 'leaveFaction', function(o, f) mayChange(o, 'leaveFaction') local m, id = mine(f) if m then put(id, { 0, m[2] or 0, m[3] == true }) end end)
  overPlayer(T, 'getFactionReputation', function(_, f) local m = mine(f) return m and m[2] or 0 end)
  overPlayer(T, 'setFactionReputation', function(o, f, v) mayChange(o, 'setFactionReputation') local m, id = mine(f) put(id, { m and m[1] or 0, floor(tonumber(v) or 0), m ~= nil and m[3] == true }) end)
  overPlayer(T, 'modifyFactionReputation', function(o, f, d) mayChange(o, 'modifyFactionReputation') local m, id = mine(f) put(id, { m and m[1] or 0, (m and m[2] or 0) + floor(tonumber(d) or 0), m ~= nil and m[3] == true }) end)
  overPlayer(T, 'expel', function(o, f) mayChange(o, 'expel') local m, id = mine(f) if m then put(id, { m[1], m[2] or 0, true }) end end)
  overPlayer(T, 'clearExpelled', function(o, f) mayChange(o, 'clearExpelled') local m, id = mine(f) if m then put(id, { m[1], m[2] or 0, false }) end end)
  overPlayer(T, 'isExpelled', function(_, f) local m = mine(f) return m ~= nil and m[3] == true end)
  overPlayer(T, 'isWerewolf', function() return S.play.werewolf == true end)
end
-- How an NPC feels about the player, as Play works it out.
over({ types.NPC }, 'getDisposition', function(old, o) local a = S.actors[keyOf(o)] if a and a.dispNow then return a.dispNow end return old(o) end)
over({ types.NPC }, 'setBaseDisposition', function(old, o, p, v) old(o, p, v) emit({ k = 'plDisp', key = keyOf(o), v = actor(o).disp }) end)
over({ types.NPC }, 'modifyBaseDisposition', function(_, o, p, d) types.NPC.setBaseDisposition(o, p, types.NPC.getBaseDisposition(o) + (tonumber(d) or 0)) end)

-- What a merchant has to pay with: its record's until it has traded.
do
  local T = { types.Actor, types.NPC, types.Creature }
  over(T, 'getBarterGold', function(_, o)
    if isPlayer(o) then return 0 end
    local a = S.actors[keyOf(o)]
    if a and a.gold then return a.gold end
    local d = data(o)
    local r = d and d.id and hostRecord('', d.id)
    return r and tonumber(r.baseGold) or 0
  end)
  over(T, 'setBarterGold', function(_, o, v)
    needGlobal('setBarterGold')
    if isPlayer(o) then return end
    actor(o).gold = math.max(0, floor(tonumber(v) or 0))
    emit({ k = 'plGold', key = keyOf(o), v = actor(o).gold })
  end)
end

---------------------------------------------------------------- what an actor carries, as objects
local function carried(owner, id) local a = S.actors[owner] return a and a.items and math.abs(tonumber(a.items[id]) or 0) or 0 end
-- `copies`: the player's kinds whose copies are not all alike (Play's `WgCopies`), `{id: { {which, count,
-- condition, charge, worn}... }}`; each row is an object of its own, as OpenMW keeps a copy with its own data apart.
local function rowsOf(owner, id) local c = owner == 'player' and S.play and S.play.copies return c and c[id] or nil end
local function copyRow(owner, id, at) for _, r in ipairs(rowsOf(owner, id) or {}) do if r[1] == at then return r end end return nil end
-- What an object stands for now: the row's count, or the kind's.
local function countOf(d)
  local at = rawget(d, 'at')
  if at == nil then return carried(rawget(d, 'owner'), rawget(d, 'id')) end
  local r = copyRow(rawget(d, 'owner'), rawget(d, 'id'), at)
  return r and tonumber(r[2]) or 0
end
local ItemData = {}
ItemData.__index = function(d, f)
  if f == 'count' then return countOf(d)
  elseif f == 'gone' then return countOf(d) <= 0
  elseif f == 'tag' then
    local r = S.created[rawget(d, 'id')] or hostRecord('', rawget(d, 'id'))
    local t = r and (r.recordType or r.__tag) or ''
    rawset(d, 'tag', t)
    return t
  elseif f == 'script' then local r = hostRecord('', rawget(d, 'id')) return r and r.mwscript or nil end
end
local function itemOf(owner, id, at)
  local key = 'inv:' .. owner .. ':' .. id .. (at and ('\1' .. at) or '')
  if not S.inv[key] then S.inv[key] = setmetatable({ id = id, owner = owner, at = at, pos = { 0, 0, 0 }, lua = {} }, ItemData) end
  return handle(key)
end
-- The objects a kind is to the scripts: one a row of copies, else the kind's one.
local function objectsOf(owner, id)
  local rows = rowsOf(owner, id)
  if not rows or #rows < 2 then return { itemOf(owner, id) } end
  local out = {}
  for _, r in ipairs(rows) do if (tonumber(r[2]) or 0) > 0 then out[#out + 1] = itemOf(owner, id, r[1]) end end
  return out
end
do
  local was = obj_of
  obj_of = function(key) return was(key) or S.inv[key] end
end
props.parentContainer = function(d) local o = S.play and rawget(d, 'owner') return o and handle(o) or nil end
do
  local cellWas = props.cell
  props.cell = function(d) if rawget(d, 'owner') then return nil end return cellWas(d) end
end
-- `at`: from that row of copies only (the page takes that copy, with its condition).
local function give(owner, id, n, at)
  if n == 0 then return end
  local a = actor(handle(owner))
  a.items = a.items or {}
  local now = math.max(0, carried(owner, id) + n)
  a.items[id] = now > 0 and now or nil
  local r = at ~= nil and n < 0 and copyRow(owner, id, at)
  if r then r[2] = math.max(0, (tonumber(r[2]) or 0) + n) end
  emit({ k = 'inv', key = owner, id = id, n = n, at = r and at or nil })
end
local function overInv(name, fn) local old = Inv[name] Inv[name] = function(self, ...) if S.play then return fn(self, ...) end return old(self, ...) end end
overInv('countOf', function(self, id) return carried(rawget(self, '__owner'), low(id)) end)
overInv('find', function(self, id) id = low(id) local o = rawget(self, '__owner') if carried(o, id) > 0 then return objectsOf(o, id)[1] end return nil end)
overInv('findAll', function(self, id) id = low(id) local o = rawget(self, '__owner') if carried(o, id) > 0 then return objectsOf(o, id) end return {} end)
overInv('getAll', function(self, t)
  local o, ids, out = rawget(self, '__owner'), {}, {}
  local a = S.actors[o]
  for id in pairs(a and a.items or {}) do if carried(o, id) > 0 then ids[#ids + 1] = id end end
  table.sort(ids)
  for _, id in ipairs(ids) do
    for _, h in ipairs(objectsOf(o, id)) do if S.inv[keyOf(h)].tag ~= 'LEVI' and (not t or t.objectIsInstance(h)) then out[#out + 1] = h end end
  end
  return out
end)
-- A container's leveled lists are rolled when it is first opened, or when a script asks (`resolve`).
overInv('isResolved', function(self)
  local o = rawget(self, '__owner')
  for id in pairs((S.actors[o] or {}).items or {}) do if S.inv[keyOf(itemOf(o, id))].tag == 'LEVI' then return false end end
  return true
end)
overInv('resolve', function(self) if not self:isResolved() then emit({ k = 'plFill', key = rawget(self, '__owner') }) end end)
local function overObj(name, fn)
  local old = Obj[name]
  Obj[name] = function(self, ...) local d = S.play and S.inv[rawget(self, '__key')] if d then return fn(self, d, ...) end return old(self, ...) end
end
overObj('remove', function(_, d, n) needGlobal('remove') local have = d.count give(d.owner, d.id, -math.min(have, n and math.max(0, floor(n)) or have), d.at) end)
-- Part of a stack, to be moved or placed next: off its owner now.
local function loose(d, n)
  made = made + 1
  local key = 'lua:' .. made
  S.objects[key] = { id = d.id, count = n, loose = true, enabled = true, tag = d.tag, script = d.script }
  return key
end
overObj('split', function(self, d, n)
  needGlobal('split')
  n = math.max(1, math.min(d.count, floor(tonumber(n) or 1)))
  if n >= d.count then return self end
  give(d.owner, d.id, -n, d.at)
  return handle(loose(d, n))
end)
overObj('moveInto', function(_, d, inv)
  needGlobal('moveInto')
  local to, n = rawget(inv, '__owner'), d.count
  if to == d.owner or n <= 0 then return end
  local r = d.at ~= nil and copyRow(d.owner, d.id, d.at)
  if r then
    -- A copy goes with its condition and charge: moved as one change, not taken and given.
    local from, dest = actor(handle(d.owner)), actor(handle(to))
    from.items, dest.items = from.items or {}, dest.items or {}
    local left = math.max(0, carried(d.owner, d.id) - n)
    from.items[d.id] = left > 0 and left or nil
    dest.items[d.id] = carried(to, d.id) + n
    r[2] = 0
    emit({ k = 'plMove', from = d.owner, to = to, id = d.id, n = n, at = d.at })
    return
  end
  give(d.owner, d.id, -n)
  give(to, d.id, n)
end)
-- Out of the inventory and into the world.
overObj('teleport', function(_, d, cell, pos, opt)
  needGlobal('teleport')
  local n = d.count
  if n <= 0 then return end
  local key = loose(d, n)
  give(d.owner, d.id, -n, d.at)
  handle(key):teleport(cell, pos, opt)
end)
-- The condition of what is carried: Play keeps each copy's own. A row of copies (`copies`) has its own; a kind
-- of one row is the copy in use.
do
  local was = types.Item.itemData
  local function itemData(o)
    local d = S.play and S.inv[keyOf(o)]
    if not d then return was(o) end
    local r = hostRecord('', d.id) or {}
    return setmetatable({}, {
      __index = function(_, f)
        local row = d.at ~= nil and copyRow(d.owner, d.id, d.at)
        if row then
          if f == 'condition' then return tonumber(row[3]) or tonumber(r.health) end
          if f == 'enchantmentCharge' then return tonumber(row[4]) end
        end
        if f == 'condition' then local c = d.owner == 'player' and (S.play.cond or {})[d.id] return c or d.lua.condition or tonumber(r.health) end
        if f == 'enchantmentCharge' then return d.owner == 'player' and (S.play.charge or {})[d.id] or d.lua.charge end
        if f == 'soul' then return d.lua.soul end
      end,
      __newindex = function(_, f, v)
        mayChange(handle(d.owner), 'itemData')
        local row = d.at ~= nil and copyRow(d.owner, d.id, d.at)
        if row and (f == 'condition' or f == 'enchantmentCharge') then
          v = f == 'condition' and math.max(0, tonumber(v) or 0) or tonumber(v)
          row[f == 'condition' and 3 or 4] = v
          emit({ k = f == 'condition' and 'plCond' or 'plCharge', id = d.id, v = v, at = d.at })
        elseif f == 'condition' then
          v = math.max(0, tonumber(v) or 0)
          d.lua.condition = v
          if d.owner == 'player' then S.play.cond = S.play.cond or {} S.play.cond[d.id] = v emit({ k = 'plCond', id = d.id, v = v }) end
        elseif f == 'enchantmentCharge' then d.lua.charge = tonumber(v) if d.owner == 'player' then S.play.charge = S.play.charge or {} S.play.charge[d.id] = tonumber(v) emit({ k = 'plCharge', id = d.id, v = tonumber(v) }) end
        elseif f == 'soul' then d.lua.soul = v
        else error('cannot set ' .. tostring(f) .. ' on ItemData', 2) end
      end,
    })
  end
  for _, t in pairs(TYPES) do if rawget(t, 'itemData') == was then rawset(t, 'itemData', itemData) end end
  types.Item.itemData = itemData
end

---------------------------------------------------------------- what is worn, held and readied
-- `equipped`: `{ {slot, id}... }`, slots by OpenMW's numbers (types.Actor.EQUIPMENT_SLOT).
local function wornOf(o) local k = keyOf(o) if k == 'player' then return S.play.equipped or {} end local a = S.actors[k] return a and a.eq or {} end
local function getEquipment(_, o, slot)
  local k, out = keyOf(o), {}
  for _, e in ipairs(wornOf(o)) do
    if carried(k, e[2]) > 0 or k ~= 'player' then
      -- Of a kind whose copies differ, the row worn.
      local h
      for _, r in ipairs(rowsOf(k, e[2]) or {}) do if r[5] == 1 then h = itemOf(k, e[2], r[1]) break end end
      out[e[1]] = h or itemOf(k, e[2])
    end
  end
  if slot ~= nil then return out[slot] end
  return out
end
over(ACTORS, 'getEquipment', getEquipment)
over(ACTORS, 'equipment', getEquipment)
over(ACTORS, 'hasEquipped', function(_, o, item)
  local id = idOf(item)
  -- A row of copies not worn is not equipped, though its kind is.
  local d = type(item) == 'table' and S.inv[keyOf(item)]
  if d and d.at ~= nil then local r = copyRow(d.owner, d.id, d.at) if r then return r[5] == 1 end end
  for _, e in ipairs(wornOf(o)) do if e[2] == id then return true end end
  return false
end)
over(ACTORS, 'setEquipment', function(_, o, eq)
  mayChange(o, 'setEquipment')
  if type(eq) ~= 'table' then error('setEquipment: a table of slots', 2) end
  if not isPlayer(o) then once('setEquipment', 'skip', 'setEquipment on an NPC: Play changes what the player wears only') return end
  local worn, ids = {}, {}
  for slot, item in pairs(eq) do
    local id = idOf(item)
    if carried('player', id) > 0 then worn[#worn + 1] = { slot, id } ids[#ids + 1] = id end
  end
  S.play.equipped = worn
  table.sort(ids)
  emit({ k = 'plEquip', ids = json.array(ids) })
end)
local function getStance(_, o) if isPlayer(o) then return S.play.stance or 0 end local a = S.actors[keyOf(o)] if a and a.stance then return a.stance end return a and a.combat and 1 or 0 end
over(ACTORS, 'getStance', getStance)
over(ACTORS, 'stance', getStance)
overPlayer(ACTORS, 'setStance', function(o, v) mayChange(o, 'setStance') v = tonumber(v) or 0 if v ~= S.play.stance then S.play.stance = v emit({ k = 'plStance', v = v }) end end)
local SPELLS = recordsOf('SPEL')
overPlayer(ACTORS, 'getSelectedSpell', function() local r = S.play.ready return r and r[1] == 'spell' and SPELLS[r[2]] or nil end)
overPlayer(ACTORS, 'getSelectedEnchantedItem', function() local r = S.play.ready return r and r[1] == 'item' and carried('player', r[2]) > 0 and itemOf('player', r[2]) or nil end)
local function ready(o, kind, x)
  mayChange(o, 'the selected magic')
  S.play.ready = x ~= nil and { kind, idOf(x) } or false
  emit({ k = 'plReady', kind = kind, id = x ~= nil and idOf(x) or '' })
end
overPlayer(ACTORS, 'setSelectedSpell', function(o, x) ready(o, 'spell', x) end)
overPlayer(ACTORS, 'setSelectedEnchantedItem', function(o, x) ready(o, 'item', x) end)
overPlayer(ACTORS, 'clearSelectedCastable', function(o) ready(o, 'spell', nil) end)

---------------------------------------------------------------- magic
-- `fx`: the effects in force on an actor, `{ {effect index, attribute or skill index or -1, magnitude,
-- source id, seconds left or -1, duration, least, most, kind} ... }`; kind: 0 a spell or potion that
-- runs out, 1 what is worn, 2 an ability, disease or curse.
local function fxOf(o) local k = keyOf(o) if k == 'player' then return S.play.fx or {} end local a = S.actors[k] return a and a.fx or {} end
local function fxId(i) return S.effectIds and S.effectIds[i + 1] or ('effect' .. i) end
local FX_NAME = {}
for name, id in pairs(MAGIC_EFFECTS) do FX_NAME[id] = (name:gsub('(%l)(%u)', '%1 %2')) end
local function fxArg(id, arg)
  if not arg or arg < 0 then return nil, nil end
  if id:find('skill') then return SKILL_IDS[arg + 1], nil end
  if id:find('attribute') then return nil, ATTRS[arg + 1] end
end
local function summed(o)
  local by, order = {}, {}
  for _, e in ipairs(fxOf(o)) do
    local id = fxId(e[1])
    local sk, at = fxArg(id, e[2])
    local key = id .. '|' .. (sk or at or '')
    local x = by[key]
    if not x then
      x = { id = id, name = FX_NAME[id] or id, affectedSkill = sk, affectedAttribute = at, magnitude = 0, magnitudeBase = 0, magnitudeModifier = 0 }
      by[key] = x
      order[#order + 1] = x
    end
    x.magnitude = x.magnitude + (tonumber(e[3]) or 0)
    x.magnitudeBase = x.magnitude
  end
  return by, order
end
local ActiveEffects = {}
function ActiveEffects:getEffect(id, arg)
  id = low(id)
  local x = summed(self.__o)[id .. '|' .. (arg and low(arg) or '')]
  if x then return x end
  return { id = id, name = FX_NAME[id] or id, magnitude = 0, magnitudeBase = 0, magnitudeModifier = 0 }
end
local function fxIndex(id) for i, x in ipairs(S.effectIds or {}) do if x == id then return i - 1 end end return nil end
local function fxChange(self, op, id, arg, v)
  mayChange(self.__o, 'activeEffects')
  id = low(id)
  local i = fxIndex(id)
  if not i then error('no magic effect ' .. id, 3) end
  local a = arg and (ATTR_AT[low(arg)] or SKILL_AT[low(arg)]) or nil
  local list = fxOf(self.__o)
  if op == 'remove' then
    for n = #list, 1, -1 do if list[n][1] == i and (not a or list[n][2] == a - 1) then table.remove(list, n) end end
  else
    list[#list + 1] = { i, a and a - 1 or -1, v, '', -1, 0, v, v, 2 }
    if keyOf(self.__o) == 'player' then S.play.fx = list end
  end
  emit({ k = 'plEffect', key = keyOf(self.__o), op = op, e = i, arg = a and a - 1 or -1, v = v or 0 })
end
function ActiveEffects:remove(id, arg) fxChange(self, 'remove', id, arg) end
function ActiveEffects:modify(v, id, arg) v = tonumber(v) or 0 if v ~= 0 then fxChange(self, 'modify', id, arg, v) end end
function ActiveEffects:set(v, id, arg) self:modify((tonumber(v) or 0) - self:getEffect(id, arg).magnitude, id, arg) end
-- A list with methods whose `pairs`, `ipairs` and `#` see its entries only.
local function listOf(entries, methods, o)
  return setmetatable(entries, { __index = function(_, k) if k == '__o' then return o end return methods[k] end })
end
over(ACTORS, 'activeEffects', function(_, o) local _, order = summed(o) return listOf(order, ActiveEffects, o) end)

local ActiveSpells = {}
local function activeList(o)
  local by, out = {}, {}
  for _, e in ipairs(fxOf(o)) do
    local src = e[4] or ''
    if src ~= '' then
      local kind = e[9] or 0
      local x = by[kind .. src]
      if not x then
        local r = hostRecord('', src)
        x = { id = src, name = r and r.name or src, activeSpellId = kind .. ':' .. src, fromEquipment = kind == 1, temporary = kind == 0, affectsBaseValues = kind == 2, stackable = false, effects = {} }
        if kind == 1 then x.item = itemOf(keyOf(o), src) end
        by[kind .. src] = x
        out[#out + 1] = x
      end
      local id = fxId(e[1])
      local sk, at = fxArg(id, e[2])
      x.effects[#x.effects + 1] = { index = #x.effects, id = id, name = FX_NAME[id] or id, affectedSkill = sk, affectedAttribute = at, magnitudeThisFrame = e[3], minMagnitude = e[7] or e[3],
        maxMagnitude = e[8] or e[3], duration = kind == 0 and e[6] or nil, durationLeft = kind == 0 and e[5] or nil }
    end
  end
  return out
end
function ActiveSpells:isSpellActive(x) local id = idOf(x) for _, s in ipairs(self) do if s.id == id then return true end end return false end
function ActiveSpells:getByActiveSpellId(id) for _, s in ipairs(self) do if s.activeSpellId == id then return s end end return nil end
function ActiveSpells:remove(id)
  mayChange(self.__o, 'activeSpells')
  local s = self:getByActiveSpellId(id)
  if not s or not s.temporary then return end
  local list = fxOf(self.__o)
  for n = #list, 1, -1 do if list[n][4] == s.id and (list[n][9] or 0) == 0 then table.remove(list, n) end end
  emit({ k = 'plUnspell', key = keyOf(self.__o), id = s.id })
end
-- Effects of a spell, potion, ingredient or enchanted item put on the actor, by their index in the record.
function ActiveSpells:add(opt)
  mayChange(self.__o, 'activeSpells')
  if type(opt) ~= 'table' or not opt.id or type(opt.effects) ~= 'table' then error('activeSpells:add: a table with id and effects', 2) end
  local id = idOf(opt.id)
  local r = S.created[id] or hostRecord('', id)
  if not r then error('activeSpells:add: no record ' .. id, 2) end
  local fx = r.effects
  if not fx and r.enchant then local en = hostRecord('ENCH', r.enchant) fx = en and en.effects end
  local list = json.array()
  for _, e in ipairs(opt.effects) do
    local n = type(e) == 'table' and e.index or e
    local x = fx and fx[(tonumber(n) or -1) + 1]
    if not x then error('activeSpells:add: ' .. id .. ' has no effect ' .. tostring(n), 2) end
    local g = type(e) == 'table' and e or {}
    local i = fxIndex(low(x.id or ''))
    local a = x.affectedAttribute and ATTR_AT[x.affectedAttribute] or x.affectedSkill and SKILL_AT[x.affectedSkill] or nil
    if i then
      list[#list + 1] = { i, a and a - 1 or -1, tonumber(g.magnitudeMin) or x.magnitudeMin or 0, tonumber(g.magnitudeMax) or x.magnitudeMax or 0, math.max(0, tonumber(g.duration) or x.duration or 0), x.affectedSkill ~= nil }
    end
  end
  emit({ k = 'plSpellOn', key = keyOf(self.__o), id = id, caster = opt.caster and keyOf(opt.caster) or nil, fx = list, sure = opt.ignoreResistances == true })
end
over(ACTORS, 'activeSpells', function(_, o) return listOf(activeList(o), ActiveSpells, o) end)

local Spells = {}
function Spells:add(x)
  mayChange(self.__o, 'spells')
  local id = idOf(x)
  if not SPELLS[id] and not S.created[id] then error('no spell ' .. id, 2) end
  if not isPlayer(self.__o) then once('spells', 'skip', 'spells:add on an NPC: Play changes the player\'s only') return end
  for _, s in ipairs(S.play.spells or {}) do if s == id then return end end
  S.play.spells = S.play.spells or {}
  table.insert(S.play.spells, id)
  self[#self + 1] = SPELLS[id] or S.created[id]
  emit({ k = 'plSpell', id = id, on = true })
end
function Spells:remove(x)
  mayChange(self.__o, 'spells')
  local id = idOf(x)
  if not isPlayer(self.__o) then return end
  for i, s in ipairs(S.play.spells or {}) do if s == id then table.remove(S.play.spells, i) emit({ k = 'plSpell', id = id, on = false }) break end end
  for i = #self, 1, -1 do if low(self[i].id) == id then table.remove(self, i) end end
end
function Spells:clear() for i = #self, 1, -1 do self:remove(self[i]) end end
function Spells:canUsePower(x) local id = idOf(x) return not (S.play.powers or {})[id] end
over(ACTORS, 'spells', function(old, o)
  local ids = isPlayer(o) and (S.play.spells or {}) or (S.actors[keyOf(o)] or {}).spells
  if not ids then return old(o) end
  local out = {}
  for _, id in ipairs(ids) do local r = SPELLS[id] if r then out[#out + 1] = r end end
  -- By id too: `spells(self)['fireball']`.
  return setmetatable(out, { __index = function(t, k)
    if k == '__o' then return o end
    if Spells[k] then return Spells[k] end
    if type(k) == 'string' then k = low(k) for i = 1, #t do if low(rawget(t, i).id) == k then return rawget(t, i) end end end
  end })
end)

---------------------------------------------------------------- the controls and the keys
-- types.Player.CONTROL_SWITCH by the page's names (WgChargen.off).
local SWITCH = { playercontrols = 'controls', playerfighting = 'fighting', playerjumping = 'jumping', playerlooking = 'looking', playermagic = 'magic', playerviewswitch = 'viewswitch', vanitymode = 'vanity' }
over({ types.Player }, 'getControlSwitch', function(_, _, k) return not (S.play.off or {})[SWITCH[k] or k] end)
over({ types.Player }, 'setControlSwitch', function(_, _, k, v)
  local n = SWITCH[k]
  if not n then error('no control switch ' .. tostring(k), 2) end
  S.play.off = S.play.off or {}
  S.play.off[n] = v == false or nil
  emit({ k = 'plSwitch', what = n, on = v ~= false })
end)
over({ types.Player }, 'isTeleportingEnabled', function() return not (S.play.off or {}).teleport end)
over({ types.Player }, 'setTeleportingEnabled', function(_, _, v) S.play.off = S.play.off or {} S.play.off.teleport = v == false or nil emit({ k = 'plSwitch', what = 'teleport', on = v ~= false }) end)
types.Player.OFFENSE_TYPE = { Theft = 0, Assault = 1, Murder = 2, Trespassing = 3, SleepingInOwnedBed = 4, Pickpocket = 5 }
-- I.Crimes (OpenMW's crimes.lua). Whether anyone saw it is worked out on the page and not known here
-- in the same call: the answer is whether an NPC in reach could have.
types.Player._runStandardCommitCrime = function(_, victim, kind, faction, arg, aware)
  if not S.play then once('crime', 'skip', 'I.Crimes.commitCrime is done in Play only') return false end
  emit({ k = 'plCommit', victim = victim and keyOf(victim) or nil, kind = kind, faction = faction or '', v = tonumber(arg) or 0, aware = aware == true })
  return S.play.watched == true or aware == true
end

local PHYS = false                -- a real key is being told to OpenMW's own bindings
local OVER = { move = false, combat = false, ui = false }   -- I.Controls' overrides
local function heldAction(id) for _, a in ipairs(S.play.held or {}) do if a == id then return true end end return false end
do
  local was = packages['openmw.input']
  packages['openmw.input'] = function(inst)
    local t = was(inst)
    local function playing(name, fn) local old = t[name] t[name] = function(...) if S.play then return fn(...) end return old(...) end end
    playing('isActionPressed', function(id) return heldAction(tonumber(id)) end)
    playing('isMouseButtonPressed', function(b) for _, x in ipairs(S.play.buttons or {}) do if x == b then return true end end return false end)
    playing('getMouseMoveX', function() return S.play.mm and S.play.mm[1] or 0 end)
    playing('getMouseMoveY', function() return S.play.mm and S.play.mm[2] or 0 end)
    local idle = t.isIdle
    playing('isIdle', function() return idle() and #(S.play.held or {}) == 0 and #(S.play.buttons or {}) == 0 and not S.play.mm end)
    -- Play does what its keys say itself; OpenMW's playercontrols.lua would do it a second time. It
    -- still answers a trigger a mod sets off.
    if builtin(inst.path, 'scripts/omw/input/playercontrols.lua') then
      local reg = t.registerTriggerHandler
      t.registerTriggerHandler = function(key, cb)
        local fn = type(cb) == 'table' and cb.fn or cb
        return reg(key, function(...) if S.play and PHYS then return end return fn(...) end)
      end
    end
    return t
  end
end
-- I.Controls: told to the page, which then leaves those keys alone. With OpenMW's built-ins off,
-- the overrides alone.
local function told(what) return function(v) OVER[what] = v ~= false and v ~= nil if S.play then emit({ k = 'plOver', move = OVER.move, combat = OVER.combat, ui = OVER.ui }) end end end
local CONTROLS = { version = 1, overrideMovementControls = told('move'), overrideCombatControls = told('combat'), overrideUiControls = told('ui') }
do
  local was = standIn
  standIn = function(name) if S.play and name == 'Controls' then return CONTROLS end return was(name) end
end

---------------------------------------------------------------- messages and a mod's words
local function gmstOf(k) local v = S.gmstText[low(k)] if v == nil then v = S.gmst[low(k)] end return v end
-- `#{sName}`: a game setting; `#{Context:key}`: a mod's own text.
local words
local function filled(text)
  return (tostring(text):gsub('#{([^}]*)}', function(k)
    local ctx, key = k:match('^([^:]+):(.+)$')
    if ctx then return words(ctx)(key) end
    local v = gmstOf(k)
    return v ~= nil and tostring(v) or k
  end))
end
-- ICU message text, as far as mods use it: `{name}`, `{n, number}`, `{n, plural, one{...} other{...}}`,
-- `{x, select, a{...} other{...}}`; `''` is a quote mark.
local function icu(text, args, n)
  local out, i = {}, 1
  while i <= #text do
    local c = text:sub(i, i)
    if c == "'" and text:sub(i + 1, i + 1) == "'" then out[#out + 1] = "'" i = i + 2
    elseif c == "'" and text:sub(i + 1, i + 1):match('[{}]') then
      local e = text:find("'", i + 1, true) or #text + 1
      out[#out + 1] = text:sub(i + 1, e - 1)
      i = e + 1
    elseif c == '#' and n ~= nil then out[#out + 1] = tostring(n) i = i + 1
    elseif c == '{' then
      local whole = text:match('^%b{}', i)
      if not whole then out[#out + 1] = text:sub(i) break end
      local body = whole:sub(2, -2)
      local name, kind, rest = body:match('^%s*([%w_]+)%s*,%s*(%a+)%s*,?%s*(.*)$')
      if not name then
        name = body:match('^%s*(.-)%s*$')
        local v = args and args[name]
        out[#out + 1] = v == nil and whole or tostring(v)
      else
        local v = args and args[name]
        if kind == 'plural' or kind == 'select' then
          local cases, off = {}, 0
          for k, b in rest:gmatch('(=?[%w_]+)%s*(%b{})') do cases[k] = b:sub(2, -2) end
          off = tonumber(rest:match('offset:(%d+)')) or 0
          local num = tonumber(v)
          local pick = cases['=' .. tostring(v)] or (kind == 'plural' and num == 1 and cases.one) or (kind == 'select' and cases[tostring(v)]) or cases.other or ''
          out[#out + 1] = icu(pick, args, kind == 'plural' and num and num - off or n)
        else
          local num = tonumber(v)
          if num and kind == 'number' and rest:match('percent') then out[#out + 1] = string.format('%d%%', floor(num * 100 + 0.5))
          elseif num and kind == 'number' then
            local dec = rest:match('%.([0#]+)')
            local s = dec and string.format('%.' .. #dec .. 'f', num) or (num == floor(num) and string.format('%d', num) or string.format('%.3f', num):gsub('0+$', ''))
            out[#out + 1] = s
          else out[#out + 1] = v == nil and whole or tostring(v) end
        end
      end
      i = i + #whole
    else
      local e = text:find("[{'#]", i + 1) or #text + 1
      out[#out + 1] = text:sub(i, e - 1)
      i = e
    end
  end
  return table.concat(out)
end
-- core.l10n(context): `l10n/<context>/<locale>.yaml` (English) and `gmst.yaml`, whose values are the
-- names of the game's own settings.
local contexts = {}
words = function(ctx)
  local c = contexts[ctx]
  if not c then
    c = { text = hostAsk('@yaml', 'l10n/' .. low(ctx) .. '/en.yaml') or {}, gmst = hostAsk('@yaml', 'l10n/' .. low(ctx) .. '/gmst.yaml') or {} }
    contexts[ctx] = c
  end
  return function(key, args)
    key = tostring(key)
    local g = c.gmst[key]
    if g ~= nil then
      -- A setting's name, or a pattern with `{gmst:sName}` in it; the arguments its `%s` and `%d` take in
      -- turn are named by the list beside it, one list a setting in the order they are written.
      local name = type(g) == 'string' and gmstOf(g) ~= nil and g or nil
      local pattern = type(g) == 'table' and g.pattern or name and '{gmst:' .. name .. '}' or nil
      if type(pattern) == 'string' then
        local lists, found, missing = type(g) == 'table' and g.variables or {}, {}, false
        local text = pattern:gsub('{gmst:([%w_]+)}', function(k)
          local vars, n, v = lists[#found + 1] or {}, 0, gmstOf(k)
          if v == nil then missing = true v = k end
          found[#found + 1] = tostring(v):gsub('%%[%-%.%d]*[sdifg]', function() n = n + 1 local x = vars[n] and args and args[vars[n]] return x ~= nil and tostring(x) or '' end)
          return '\1' .. #found .. '\2'
        end)
        if not missing then return (icu(text, args):gsub('\1(%d+)\2', function(i) return found[tonumber(i)] end)) end
      end
    end
    local v = c.text[key]
    if v == nil then return key end
    return filled(icu(tostring(v), args))
  end
end
do
  local was = packages['openmw.core']
  packages['openmw.core'] = function(inst)
    local core = was(inst)
    local old = core.l10n
    core.l10n = function(ctx, ...)
      if not S.play then return old(ctx, ...) end
      return words(tostring(ctx))
    end
    local quiet = core.isWorldPaused
    core.isWorldPaused = function() return quiet() or (S.play ~= nil and S.play.standing == true) end
    return core
  end
end

---------------------------------------------------------------- the menus
-- `modes`: OpenMW's UI modes for what Play has open, the last on top; `windows`: the ones on screen.
-- A mode's windows by OpenMW's ids where they are not the mode's own name (95_wg_play_lua.js MODE_WINDOWS says the same);
-- character creation and the load screens have none.
local MODE_WINDOWS = { Interface = { 'Inventory', 'Map', 'Magic', 'Stats' }, Container = { 'Container', 'Inventory' }, Companion = { 'Companion', 'Inventory' }, Barter = { 'Trade', 'Inventory' },
  Rest = { 'WaitDialog' }, LevelUp = { 'LevelUpDialog' }, Jail = { 'JailScreen' }, Enchanting = { 'EnchantingDialog' }, QuickKeysMenu = { 'QuickKeys' }, Loading = {}, LoadingWallpaper = {}, MainMenu = {} }
local MODES = { 'Interface', 'Container', 'Companion', 'MainMenu', 'Journal', 'Scroll', 'Book', 'Alchemy', 'Repair', 'QuickKeysMenu', 'Dialogue', 'Barter', 'Rest', 'SpellBuying',
  'SpellCreation', 'Travel', 'Enchanting', 'Recharge', 'Training', 'MerchantRepair', 'LevelUp', 'ChargenName', 'ChargenRace', 'ChargenBirth', 'ChargenClass', 'ChargenClassGenerate',
  'ChargenClassPick', 'ChargenClassCreate', 'ChargenClassReview', 'Loading', 'LoadingWallpaper', 'Jail', 'Merchant' }
local WINDOWS = { 'Alchemy', 'Barter', 'Book', 'Companion', 'Container', 'Dialogue', 'Inventory', 'Journal', 'Magic', 'Map', 'QuickKeys', 'Recharge', 'Repair', 'Scroll', 'SpellBuying',
  'SpellCreation', 'Stats', 'Trade', 'Training', 'Travel', 'EnchantingDialog', 'LevelUpDialog', 'MerchantRepair', 'WaitDialog', 'JailScreen' }
local function same(a, b) if #a ~= #b then return false end for i = 1, #a do if a[i] ~= b[i] then return false end end return true end
local function modeChanged(byLua, arg)
  for _, i in ipairs(byKey.player or {}) do if not i.dead then call(i, i.handlers._onUiModeChanged, byLua, arg) end end
end
do
  local was = packages['openmw.ui']
  packages['openmw.ui'] = function(inst)
    local t = was(inst)
    local function playing(name, fn) local old = t[name] t[name] = function(...) if S.play then return fn(...) end if old then return old(...) end end end
    playing('showMessage', function(text, opt) emit({ k = 'msg', text = filled(text) }) end)
    playing('_showInteractiveMessage', function(text) emit({ k = 'plBox', text = filled(text) }) end)
    playing('_getAllUiModes', function() local m = {} for _, n in ipairs(MODES) do m[n] = n end return m end)
    playing('_getAllWindowIds', function() local m = {} for _, n in ipairs(WINDOWS) do m[n] = n end return m end)
    playing('_getAllowedWindows', function(mode)
      local out = {}
      local shut = S.play.shut or {}
      local list = MODE_WINDOWS[mode] or (string.sub(tostring(mode), 1, 7) == 'Chargen' and {} or { mode })
      for _, w in ipairs(list) do if not shut[w] then out[#out + 1] = w end end
      return out
    end)
    playing('_isWindowVisible', function(w) for _, x in ipairs(S.play.windows or {}) do if x == w then return true end end return false end)
    playing('_setWindowDisabled', function(w, on) S.hiddenWin = S.hiddenWin or {} if (S.hiddenWin[w] or false) ~= (on == true) then S.hiddenWin[w] = on == true emit({ k = 'plWindow', window = w, off = on == true }) end end)
    playing('_getUiModeStack', function() local out = {} for i, m in ipairs(S.play.modes or {}) do out[i] = m end return out end)
    playing('_setUiModeStack', function(stack, target)
      local ok = {}
      for _, n in ipairs(MODES) do ok[n] = true end
      local want = {}
      for i, m in ipairs(stack or {}) do if not ok[m] then error('no UI mode ' .. tostring(m), 2) end want[i] = m end
      S.play.modes = want
      local key = target ~= nil and keyOf(target) or nil
      emit({ k = 'plModes', modes = json.array(want), target = key })
      modeChanged(true, target)
    end)
    return t
  end
end

---------------------------------------------------------------- the camera
do
  local was = packages['openmw.camera']
  packages['openmw.camera'] = function(inst)
    local t = was(inst)
    -- OpenMW's own camera scripts run the game's camera; Play has its own, so what they set is kept as
    -- in the Preview. A mod's calls move Play's.
    local own = builtin(inst.path, 'scripts/omw/camera/')
    local C = S.camera
    local function cam() return S.play and S.play.cam end
    local function get(name, fn) local old = t[name] t[name] = function(...) local c = cam() if c then return fn(c, ...) end return old(...) end end
    local function set(name, fn) local old = t[name] t[name] = function(...) local c = cam() if c and not own then return fn(c, ...) end return old(...) end end
    local function num(v) v = tonumber(v) if not v or v ~= v or v == huge or v == -huge then error('camera: a finite number', 3) end return v end
    get('getMode', function(c) return c.mode or 1 end)
    get('getPosition', function(c) return v3(c.pos[1], c.pos[2], c.pos[3]) end)
    get('getTrackedPosition', function(c) return v3(c.eye[1], c.eye[2], c.eye[3]) end)
    get('getThirdPersonDistance', function(c) return c.dist or 0 end)
    get('getFieldOfView', function(c) return c.fov or C.fov end)
    get('getBaseFieldOfView', function(c) return c.base or C.fov end)
    set('setMode', function(c, m)
      m = tonumber(m)
      if m ~= 1 and m ~= 2 then once('camera:mode', 'skip', 'camera.setMode: Play has the first and the third person; the static, preview and vanity views are kept for the scripts only') C.mode = m return end
      if m ~= c.mode then c.mode = m emit({ k = 'plCam', mode = m }) end
    end)
    set('setYaw', function(_, v) S.player.yaw = num(v) emit({ k = 'plCam', yaw = v }) end)
    set('setPitch', function(_, v) S.player.pitch = num(v) emit({ k = 'plCam', pitch = v }) end)
    set('setFieldOfView', function(c, v) v = num(v) c.fov = v C.fov = v emit({ k = 'plCam', fov = v }) end)
    set('showCrosshair', function(_, on) emit({ k = 'plCam', crosshair = on ~= false }) end)
    return t
  end
end

---------------------------------------------------------------- the quests
-- `quest.finished` as a script set it: the plugins' own mark is on the INFO, which is not read here.
do
  local was = types.Player.quests
  local finished = {}
  S.questFinished = finished
  local function wrap(q)
    return setmetatable({}, {
      __index = function(_, f) if f == 'finished' and S.play then return finished[q.id] == true end return q[f] end,
      __newindex = function(_, f, v) if f == 'finished' and S.play then finished[q.id] = v == true return end q[f] = v end,
    })
  end
  types.Player.quests = function(o)
    local l = was(o)
    if not S.play then return l end
    local out = {}
    for id in pairs(S.journal) do out[id] = wrap(l[id]) end
    return setmetatable(out, { __index = function(t, id) if type(id) ~= 'string' then return nil end local q = wrap(l[id]) rawset(t, low(id), q) return q end })
  end
end

---------------------------------------------------------------- using an item, and going somewhere
do
  local was = packages['openmw.world']
  packages['openmw.world'] = function(inst)
    local w = was(inst)
    -- The game's own `timescale` is what Play's hours go by.
    local scale = w.setGameTimeScale
    rawset(w, 'setGameTimeScale', function(r) scale(r) if S.play then emit({ k = 'global', name = 'timescale', v = S.gameScale }) end end)
    -- I.ItemUsage: worn, held, drunk or eaten, as Play does it.
    rawset(w, '_runStandardUseAction', function(o, by, force)
      if not S.play then once('use', 'skip', 'UseItem is done in Play only') return end
      local d = S.inv[keyOf(o)]
      if not d or d.owner ~= 'player' or not isPlayer(by) then once('useitem', 'skip', 'UseItem: Play uses what the player carries only') return end
      emit({ k = 'plUse', id = d.id, force = force == true })
    end)
    return w
  end
  local tele = Obj.teleport
  Obj.teleport = function(self, cell, pos, opt)
    if not (S.play and rawget(self, '__key') == 'player') then return tele(self, cell, pos, opt) end
    needGlobal('teleport')
    local name = type(cell) == 'table' and cell.name or cell
    local ext = type(cell) == 'table' and cell.isExterior or (type(cell) ~= 'table' and (name == nil or name == ''))
    local rz
    if type(opt) == 'table' and rawget(opt, 'rotation') then rz = opt.rotation:getYaw() elseif getmetatable(opt) == T then rz = opt:getYaw() end
    emit({ k = 'plTeleport', cell = ext and '' or name, pos = { pos.x, pos.y, pos.z }, rz = rz or S.player.yaw or 0 })
  end
end

---------------------------------------------------------------- hits
-- Who has a mod's own Combat handler: only their blows wait for the Lua (95_wg_play_lua.js `blow`).
local HIT = {}
types.Actor._onHit = function(o, a)
  if not S.play then return end
  local function dmg(k) return type(a.damage) == 'table' and tonumber(a.damage[k]) or 0 end
  emit({ k = 'plHit', key = keyOf(o), by = a.attacker and keyOf(a.attacker) or nil, hit = a.successful ~= false, hp = dmg('health'), fp = dmg('fatigue'), mp = dmg('magicka'), id = a.wgId })
end
for _, t in ipairs({ types.NPC, types.Creature, types.Player }) do rawset(t, '_onHit', types.Actor._onHit) end

---------------------------------------------------------------- what the scripts save
local function pack_(v, deep)
  local t = type(v)
  if t == 'number' then if v ~= v then return { ['$num'] = 'nan' } elseif v == huge then return { ['$num'] = 'inf' } elseif v == -huge then return { ['$num'] = '-inf' } end return v end
  if t == 'string' or t == 'boolean' then return v end
  if t ~= 'table' or deep > 40 then return nil end
  local mt = getmetatable(v)
  if keyOf(v) then return { ['$obj'] = keyOf(v) } end
  if mt == V3 then return { ['$v3'] = { v.x, v.y, v.z } } elseif mt == V2 then return { ['$v2'] = { v.x, v.y } } elseif mt == Color then return { ['$color'] = { v.r, v.g, v.b, v.a } }
  elseif mt == T then local m = {} for i = 1, 9 do m[i] = v.m[i] end return { ['$tf'] = { m, { v.o.x, v.o.y, v.o.z } } } end
  local out = json.array()
  for k, x in pairs(roBacking[v] or v) do
    local a, b = pack_(k, deep + 1), pack_(x, deep + 1)
    if a ~= nil and b ~= nil then out[#out + 1] = json.array({ a, b }) end
  end
  return { ['$table'] = out }
end
local function unpack_(v)
  if type(v) ~= 'table' then return v end
  if v['$obj'] then
    local k = v['$obj']
    -- A row of copies is no longer known by its place after a load: the kind's object stands for it.
    local own, id = string.match(k, '^inv:(.-):([^\1]*)')
    if own then return itemOf(own, id) end
    return handle(k)
  end
  if v['$tf'] then local m, o = v['$tf'][1], v['$tf'][2] return setmetatable({ m = m, o = v3(o[1], o[2], o[3]) }, T) end
  if v['$table'] then local t = {} for _, p in ipairs(v['$table']) do local k = unpack_(p[1]) if k ~= nil then t[k] = unpack_(p[2]) end end return t end
  return revive(v)
end
-- What a mod stores: a section lives as long as `setLifeTime` says; what is persistent, or lasts the
-- session, goes into the save.
do
  local was, life, seen = section, {}, {}
  section = function(name)
    local s = was(name)
    if not seen[name] then
      seen[name] = s
      s.wrote = {}
      local set, reset = s.set, s.reset
      s.set = function(self, k, v)
        if S.play and k ~= nil and (S.play.started or S.restoring or (current and not builtin(current.path, 'scripts/omw/'))) then s.wrote[k] = true end
        return set(self, k, v)
      end
      s.reset = function(self, t) for k in pairs(t or {}) do s.wrote[k] = true end return reset(self, t) end
      s.setLifeTime = function(_, v) life[name] = v end
      s.removeOnExit = function() life[name] = 2 end
      -- A copy is the script's own; the stored value is not changed through it.
      s.getCopy = function(_, k) return unpack_(pack_(s:get(k), 0)) end
    end
    return s
  end
  -- What the mods wrote themselves: a default OpenMW's settings scripts put in is put in again.
  S.stored = function()
    local out = {}
    for name, s in pairs(seen) do
      if life[name] ~= 2 and next(s.wrote or {}) then
        local v = {}
        for k in pairs(s.wrote) do v[k] = s:get(k) end
        out[name] = { life = life[name] or 0, v = pack_(v, 0) }
      end
    end
    return out
  end
end
local function saveKey(inst) return (inst.key or 'global') .. '|' .. low(inst.path):gsub('\\', '/') end
local function save()
  local list = {}
  for _, i in ipairs(scripts) do
    if not i.dead then
      local e = { path = i.path, key = i.key, ctx = i.ctx }
      local ok, v = true, nil
      if i.handlers.onSave then ok, v = call(i, i.handlers.onSave) end
      if ok and v ~= nil then e.v = pack_(v, 0) end
      -- The timers of a named callback (registerTimerCallback) go on after a load.
      local ts = {}
      for _, t in ipairs(timers) do
        if t.inst == i and type(t.cb) == 'table' and t.cb.name and not t.real then ts[#ts + 1] = { name = t.cb.name, left = t.at - S.sim, game = t.game == true, arg = pack_(t.arg, 0) } end
      end
      if #ts > 0 then e.timers = json.array(ts) end
      list[saveKey(i)] = e
    end
  end
  local done = {}
  for id, v in pairs(S.questFinished) do if v then done[#done + 1] = id end end
  return { scripts = list, stored = S.stored(), finished = json.array(done), created = S.created, createdN = S.createdN or 0, made = made, sim = S.sim }
end
do
  local was = instantiate
  instantiate = function(path, key, ctx, init)
    local sv = S.saved and S.saved[(key or 'global') .. '|' .. low(path):gsub('\\', '/')]
    local inst
    if not sv then inst = was(path, key, ctx, init)
    else
      -- A script the save knows: onLoad with what it saved, in place of onInit.
      S.saved[saveKey({ key = key, path = path })] = nil
      local wasCall = call
      call = function(i, fn, ...)
        if i.path == path and i.key == key and fn ~= nil and fn == i.handlers.onInit then return true end
        if i.path == path and i.key == key and fn ~= nil and fn == i.handlers.onActive then
          call = wasCall
          call(i, i.handlers.onLoad, unpack_(sv.v), init)
        end
        return wasCall(i, fn, ...)
      end
      local ok
      ok, inst = pcall(was, path, key, ctx, init)
      if call ~= wasCall then call = wasCall if ok and inst then call(inst, inst.handlers.onLoad, unpack_(sv.v), init) end end
      if not ok then error(inst, 0) end
      for _, t in ipairs(inst and sv.timers or {}) do timers[#timers + 1] = { at = S.sim + (tonumber(t.left) or 0), cb = { name = t.name }, arg = unpack_(t.arg), inst = inst, game = t.game == true } end
    end
    if not inst then return inst end
    if inst.key and inst.events.Hit and not builtin(path, 'scripts/omw/') then HIT[inst.key] = true end
    if inst.key and (ifaceLocal[inst.key] or {}).Combat and builtin(path, 'scripts/omw/combat/interface_local.lua') then
      -- A mod's hit handler on this actor.
      local I = ifaceLocal[inst.key].Combat
      local add = I.addOnHitHandler
      I.addOnHitHandler = function(fn) if current and not builtin(current.path, 'scripts/omw/') then HIT[inst.key] = true end return add(fn) end
    end
    if inst.key == 'player' and builtin(path, 'scripts/omw/input/playercontrols.lua') and ifaceLocal.player and ifaceLocal.player.Controls then
      local I = ifaceLocal.player.Controls
      for what, name in pairs({ move = 'overrideMovementControls', combat = 'overrideCombatControls', ui = 'overrideUiControls' }) do
        local set, tell = I[name], told(what)
        I[name] = function(v) tell(v) return set(v) end
      end
    end
    return inst
  end
end

---------------------------------------------------------------- what a script sees of ours
-- OpenMW's objects, vectors and UI elements are userdata, and mods tell them from tables by it.
do
  local was = sandbox
  local ours = { [Obj] = true, [V2] = true, [V3] = true, [T] = true, [Color] = true, [Element] = true, [Inv] = true, [Cell] = true, [Content] = true }
  sandbox = function(inst)
    local env = was(inst)
    if S.play then
      local plainType = env.type
      env.type = function(...)
        local t = plainType(...)
        if t == 'table' then
          local v = ...
          local mt = getmetatable(v)
          if mt and ours[mt] or keyOf(v) then return 'userdata' end
        end
        return t
      end
    end
    return env
  end
end

---------------------------------------------------------------- each frame
local function toPlayer(name, ...) for _, i in ipairs(byKey.player or {}) do if not i.dead then call(i, i.handlers[name], ...) end end end
local function toGlobals(name, ...) for _, i in ipairs(scripts) do if i.ctx == 'global' and not i.dead then call(i, i.handlers[name], ...) end end end
local EVENT = {}
function EVENT.skill(e) toPlayer('_onSkillUse', SKILL_IDS[e.i + 1], e.use, e.scale) end
function EVENT.raise(e) toPlayer('_onSkillLevelUp', SKILL_IDS[e.i + 1], e.source) end
function EVENT.teleported() toPlayer('onTeleported') end
function EVENT.activated(e) for _, i in ipairs(byKey[e.key] or {}) do if not i.dead then call(i, i.handlers.onActivated, handle('player')) end end end
function EVENT.consume(e)
  made = made + 1
  local key = 'lua:' .. made
  local r = hostRecord('', e.id)
  S.objects[key] = { id = e.id, count = 0, loose = true, enabled = true, tag = r and r.recordType or '' }
  for _, i in ipairs(byKey[e.key or 'player'] or {}) do if not i.dead then call(i, i.handlers.onConsume, handle(key)) end end
end
function EVENT.died(e) sendLocal(e.key, 'Died', {}) end
function EVENT.hit(e)
  local dmg = {}
  if (e.hp or 0) ~= 0 then dmg.health = e.hp end
  if (e.fp or 0) ~= 0 then dmg.fatigue = e.fp end
  -- Armor, the difficulty and the stagger are Play's and already in the numbers.
  sendLocal(e.key, 'Hit', { attacker = e.by and handle(e.by) or nil, weapon = e.weapon and e.by and itemOf(e.by, e.weapon) or nil, ammo = e.ammo, sourceType = e.source or 'melee', type = e.type,
    strength = e.strength or 1, windUp = e.strength or 1, successful = e.hit ~= false, damage = dmg, ignoreArmor = true, ignoreDifficulty = true, ignoreStagger = true, muteSound = true, wgId = e.id })
  -- With OpenMW's combat scripts off nothing else answers it: the blow lands as it was.
  if e.id and not (ifaceLocal[e.key] or {}).Combat then emit({ k = 'plHit', key = e.key, by = e.by, hit = true, hp = e.hp or 0, fp = e.fp or 0, mp = 0, id = e.id }) end
end
---------------------------------------------------------------- MWSE's report-only events (Static 2026-12-26)
-- What Play did, told after it happened to the MWSE mods that registered for it (the page sends only those the status
-- lists): nothing in them can block or change the action (PLAY_LUA.md). The names and fields are MWSE's own.
local MWSE_PLAY = { 'exerciseSkill', 'skillRaised', 'equip', 'equipped', 'unequipped', 'attack', 'damaged', 'death',
  'spellCasted', 'crimeWitnessed', 'barterOffer', 'lockPick', 'trapDisarm', 'journal', 'menuEnter', 'menuExit' }
local MW_SOURCE = { trainer = 'training', book = 'book', progress = 'progress', jail = 'jail' }
local function mwMob(k) if k == nil then return nil end local r = mwse_ref(k) return r and r.mobile end
local function mwObj(id) if id == nil then return nil end return MW.object(id) or mwse_partial('tes3object', { id = id, name = id }) end
local MW_BUILD = {
  exerciseSkill = function(e) return { skill = e.i, progress = tonumber(e.p) or 0 } end,
  skillRaised = function(e) return { skill = e.i, level = e.level, source = MW_SOURCE[e.source] or e.source } end,
  equip = function(e) return { reference = mwse_ref(e.key), item = mwObj(e.id) } end,
  equipped = function(e) return { reference = mwse_ref(e.key), actor = mwse_ref(e.key).object, mobile = mwMob(e.key), item = mwObj(e.id) } end,
  unequipped = function(e) return { reference = mwse_ref(e.key), actor = mwse_ref(e.key).object, mobile = mwMob(e.key), item = mwObj(e.id) } end,
  attack = function(e) return { reference = mwse_ref(e.key), mobile = mwMob(e.key), targetReference = e.target and mwse_ref(e.target) or nil, targetMobile = mwMob(e.target) } end,
  damaged = function(e) return { reference = mwse_ref(e.key), mobile = mwMob(e.key), damage = tonumber(e.hp) or 0, attackerReference = e.by and mwse_ref(e.by) or nil,
    attacker = mwMob(e.by), source = e.by and 'attack' or 'script', killingBlow = false } end,
  death = function(e) return { reference = mwse_ref(e.key), mobile = mwMob(e.key), killer = mwMob(e.by) } end,
  spellCasted = function(e) return { caster = mwse_ref(e.key), target = e.target and mwse_ref(e.target) or nil, source = mwObj(e.k) } end,
  crimeWitnessed = function(e) return { type = string.lower(tostring(e.type or '')), witnessReference = mwse_ref(e.key), witness = mwMob(e.key), value = tonumber(e.value) or 0,
    victimReference = e.victim and mwse_ref(e.victim) or nil, victimMobile = mwMob(e.victim), position = mwse_ref('player').position } end,
  barterOffer = function(e) return { mobile = mwMob(e.key), success = e.success == true, value = tonumber(e.value) or 0, offer = tonumber(e.offer) or 0 } end,
  lockPick = function(e) return { reference = mwse_ref(e.key), picker = mwMob('player'), tool = mwObj(e.tool), lockPresent = true } end,
  trapDisarm = function(e) return { reference = mwse_ref(e.key), disarmer = mwMob('player'), tool = mwObj(e.tool), trapPresent = true } end,
}
function EVENT.mw(e) local b = MW_BUILD[e.n] if b then mwse_fire(e.n, b(e)) end end
-- The names a running MWSE mod registered that Play can tell (the status's `mwse`, read by 95_wg_play_lua.js `mw`).
local function mwseWants()
  local out = json.array()
  for _, n in ipairs(MWSE_PLAY) do
    for _, h in ipairs(mwse_ev[n] or {}) do if not h.inst.dead then out[#out + 1] = n break end end
  end
  return out
end
local seenQuests
local function playMerge(a)
  local p = a.play
  if p == nil then return end
  if p == false then S.play, S.paused.play = nil, nil return end
  local first = S.play == nil
  S.play = S.play or {}
  local modes = p.modes
  p.modes = nil
  for k, v in pairs(p) do S.play[k] = v end
  S.play.mm, S.play.actions, S.play.mouse, S.play.wheel, S.play.events = p.mm, p.actions, p.mouse, p.wheel, p.events
  -- The world the page holds still (a menu is up): no simulation time, no onUpdate.
  S.paused.play = S.play.standing and 'play' or nil
  if p.gains then for i, g in ipairs(p.gains) do local r = STATS.Skill.records[i] if r then r.skillGain = g end end end
  if p.timescale and tonumber(p.timescale) then S.gameScale = tonumber(p.timescale) end
  if first then S.play.modes = modes or {} S.play.first = true
  elseif modes and not same(modes, S.play.modes or {}) then
    local was = #(S.play.modes or {}) > 0
    S.play.modes = modes
    modeChanged(false, p.target and handle(p.target) or nil)
    -- MWSE: a menu opened over the world, or the last one closed.
    local now = #modes > 0
    if now and not was then mwse_fire('menuEnter', { menuMode = true, menu = nil })
    elseif was and not now then mwse_fire('menuExit', { menuMode = false }) end
  end
end
do
  local was = __wg_merge
  __wg_merge = function(a)
    was(a)
    if a.play ~= nil then playMerge(a) end
    if not S.play then return end
    -- The journal's changes, once each (what it held at the start is no news).
    local first = seenQuests == nil
    seenQuests = seenQuests or {}
    for id, v in pairs(a.journal or {}) do
      if seenQuests[id] ~= v then
        local fresh = seenQuests[id] == nil
        seenQuests[id] = v
        if not first and S.play.started then
          toPlayer('onQuestUpdate', id, v)
          mwse_fire('journal', { topic = mwObj(id), index = v, new = fresh, info = nil })
        end
      end
    end
  end
end
-- What a script did to `self.controls` of the player beyond what the held keys say.
local sentCtl
local function expected()
  local function h(id) return heldAction(id) and 1 or 0 end
  if S.play.standing or (S.play.off or {}).controls then return { 0, 0, false, false } end
  return { h(7) - h(8), h(6) - h(5), heldAction(17), heldAction(24) }
end
local function playControls()
  local c = S.controls.player
  if not c then return end
  local want, move, use = nil, OVER.move, OVER.combat
  local e = expected()
  if not move and (math.abs((c.movement or 0) - e[1]) > 0.5 or math.abs((c.sideMovement or 0) - e[2]) > 0.5) then move = true end
  if move or use then want = { m = c.movement or 0, s = c.sideMovement or 0, run = c.run == true, jump = c.jump == true, sneak = c.sneak == true, move = move, use = use and (tonumber(c.use) or 0) or nil } end
  local sig = want and json.encode(want) or ''
  if sig ~= (sentCtl or '') then sentCtl = sig emit({ k = 'plControls', c = want or false }) end
  if (c.yawChange or 0) ~= 0 or (c.pitchChange or 0) ~= 0 then emit({ k = 'plLook', y = c.yawChange or 0, p = c.pitchChange or 0 }) c.yawChange, c.pitchChange = 0, 0 end
  if not OVER.move then c.jump = false end
end
local function begin()
  S.play.started = true
  if S.play.newGame then toGlobals('onNewGame') end
  toGlobals('onPlayerAdded', handle('player'))
end
do
  local was = __wg_start
  __wg_start = function(arg)
    local out = was(arg)
    if not S.play then return out end
    begin()
    -- Scripts added to the player while it was played (addScript), known to the save only.
    for _, e in pairs(S.saved or {}) do if e.key == 'player' and e.ctx == 'player' then instantiate(e.path, 'player', 'player') end end
    local first, more = json.decode(out), json.decode(answer())
    for _, x in ipairs(more.effects) do table.insert(first.effects, x) end
    for _, x in ipairs(more.log) do table.insert(first.log, x) end
    first.effects, first.log, first.status = json.array(first.effects), json.array(first.log), more.status
    return json.encode(first)
  end
end
-- The start's state is merged before the first script runs: a save's values go in there.
do
  local was = __wg_merge
  __wg_merge = function(a)
    if a.effectIds then S.effectIds = a.effectIds end
    was(a)
    local sv = a.saved
    if type(sv) ~= 'table' then return end
    S.saved = sv.scripts or {}
    for _, id in ipairs(sv.finished or {}) do S.questFinished[id] = true end
    for id, r in pairs(sv.created or {}) do S.created[id] = r end
    S.createdN, made = tonumber(sv.createdN) or 0, math.max(made, tonumber(sv.made) or 0)
    if tonumber(sv.sim) then S.sim = sv.sim end
    S.restoring = true
    for name, e in pairs(sv.stored or {}) do
      local s = section(name)
      if e.life and e.life ~= 0 then s:setLifeTime(e.life) end
      local v = unpack_(e.v)
      for k, x in pairs(type(v) == 'table' and v or {}) do s:set(k, x) end
    end
    S.restoring = nil
  end
end
-- The player's keys, buttons and events, before the frame's own work; the controls after it.
S.playFrame = function()
  local p = S.play
  if not p then return end
  local e = expected()
  local c = S.controls.player
  -- Without OpenMW's own playercontrols.lua, what the held keys say is there to read.
  if c and not (ifaceLocal.player or {}).Controls and not OVER.move then c.movement, c.sideMovement, c.run, c.sneak = e[1], e[2], e[3], e[4] end
  for _, b in ipairs(p.mouse or {}) do toPlayer(b[2] and 'onMouseButtonPress' or 'onMouseButtonRelease', b[1]) end
  if p.wheel then toPlayer('onMouseWheel', p.wheel[1], p.wheel[2]) end
  for _, id in ipairs(p.actions or {}) do
    for _, i in ipairs(byKey.player or {}) do
      if not i.dead and i.handlers.onInputAction then
        PHYS = builtin(i.path, 'scripts/omw/input/actionbindings.lua')
        call(i, i.handlers.onInputAction, id)
        PHYS = false
      end
    end
  end
  for _, x in ipairs(p.events or {}) do local fn = EVENT[x.e] if fn then fn(x) end end
  p.mouse, p.wheel, p.actions, p.events = nil, nil, nil, nil
end
S.playEnd = function()
  if not S.play then return end
  playControls()
  if S.play.save then S.play.save = nil emit({ k = 'plSaved', data = save() }) end
end
do
  local was = status
  status = function()
    local s = was()
    if S.play then
      local hit = json.array()
      for k in pairs(HIT) do hit[#hit + 1] = k end
      local tags, skill, act, raise = false, false, false, false
      for k in pairs(S.paused) do if k ~= 'play' then tags = true end end
      for _, i in ipairs(byKey.player or {}) do if not i.dead and i.handlers._onSkillUse then skill = true end end
      for _, i in ipairs(byKey.player or {}) do if not i.dead and i.handlers._onSkillLevelUp then raise = true end end
      -- OpenMW's playerskillhandlers.lua is what makes a use count, and a raise land: without it nothing would.
      -- TODO(guess): which built-in registers _onSkillLevelUp and holds its default (TODO.md, Play's Lua guesses).
      local handlers = hasScript('scripts/omw/playerskillhandlers.lua', 'player')
      skill, raise = skill and handlers, raise and handlers
      for _, i in ipairs(scripts) do if not i.dead then act = true break end end
      s.play = { paused = tags, skill = skill, raise = raise, hit = hit, activate = act, ui = (ifaceLocal.player or {}).UI ~= nil, scale = S.simScale,
        mwse = mwseWants() }
    end
    return s
  end
end
end)()
