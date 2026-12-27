-- Wraithguard: OpenMW Lua in the Preview, the Lua side (viewcore::luarun runs it).
--
-- The load order's scripts and OpenMW's own built-ins (resources/vfs, vfs-mw) run against a
-- copy of the scene the page keeps here: each frame `__wg_step` takes what changed (JSON)
-- and answers what the scripts did (JSON). Nothing here calls out of Lua, so it runs the
-- same on the install's LuaJIT and on Lua 5.4, and a script's error stays a Lua error.
--
-- Written for this page from OpenMW's API documentation and its resources/lua_api; the
-- engine-side functions OpenMW's built-ins call (`self:_startAiTravel`, `world.
-- _runStandardActivationAction`, ...) are answered from the scene. Lua 5.1 as LuaJIT
-- reads it. Copyright (c) 2026 StaticNation, GPL-2.0 as part of the viewer.

local G = _G
-- LuaJIT runs a hot loop as machine code, where no debug hook fires: the time limit below
-- (a count hook) does not see `while true do end` once it is compiled (found running the
-- tests on LuaJIT 2.1, 2026-11-23). The compiler is on all the same (Static 2026-11-23: the
-- scripts ran several times slower interpreted): what stops such a loop is the worker's
-- deadline (luaproc.rs), which ends the whole Lua after its time. `__wg_set_jit('off')`
-- turns it off, for every hook to fire (the tests of the limits on LuaJIT). `jit` is no
-- script's either way.
local JIT = jit
function __wg_set_jit(arg)
  if JIT and JIT.off then
    if arg == 'off' then JIT.off() JIT.flush() else JIT.on() end
  end
  return arg == 'off' and 'off' or 'on'
end
-- The engine's ray against the scene's collision (luarun.rs), the one call out of Lua.
local RAY = __wg_ray
__wg_ray = nil
local unpack = unpack or table.unpack
local floor, huge = math.floor, math.huge
-- The C string functions, before the scripts' safe ones replace them (`string.find` below).
local RAW_FIND, RAW_SUB, RAW_BYTE = string.find, string.sub, string.byte
local atan2 = math.atan2 or math.atan

------------------------------------------------------------------------ limits on mod scripts
-- Security audit 2026-11-20, F2: a mod's script is somebody else's code. One that loops for ever, or
-- fills memory, must stop and be named, not freeze the Preview. Each call into a script (`call`
-- below) has a time budget and a memory allowance; a count hook (`debug.sethook`, the one thing
-- here that can interrupt Lua code, on LuaJIT and on Lua 5.4 alike) checks them every few
-- thousand instructions and raises TIMEOUT. A script that is stopped is dead (no more of its
-- handlers run), and the guard cannot be caught by the script's own `pcall`, `xpcall` or
-- coroutines: the sandbox's versions of those raise it again (see `sandbox`).
local LIMITS = { seconds = 0.5, memory_kb = 256 * 1024, every = 20000 }
local TIMEOUT = 'stopped: the script ran too long or used too much memory'
local deadline, memory_top, timedOut = math.huge, math.huge, false
local dbg = G.debug
local clock, gcount = os.clock, collectgarbage
local function tick()
  if timedOut then error(TIMEOUT, 0) end
  if clock() > deadline or gcount('count') > memory_top then
    timedOut = true
    error(TIMEOUT, 0)
  end
end
local function arm(thread)
  if not (dbg and dbg.sethook) then return end
  if thread then dbg.sethook(thread, tick, '', LIMITS.every) else dbg.sethook(tick, '', LIMITS.every) end
end
arm()
-- The tests (and a slow machine) change them: seconds and kilobytes over what is in use when a call starts.
function __wg_set_limits(arg)
  local seconds, kb = tostring(arg):match('^([%d%.]+),(%d+)$')
  LIMITS.seconds, LIMITS.memory_kb = tonumber(seconds) or LIMITS.seconds, tonumber(kb) or LIMITS.memory_kb
  return ''
end
-- string.rep is how one line of Lua asks for gigabytes at once, before any hook can look.
do
  local rep, MAX = string.rep, 16 * 1024 * 1024
  string.rep = function(str, n, sep)
    str, n = tostring(str), tonumber(n) or 0
    if n > 0 and (#str + #(sep or '')) * n > MAX then error('string.rep: the result would be over 16 MB', 2) end
    return rep(str, n, sep)
  end
end
local function pack(...) return { n = select('#', ...), ... } end
-- Pattern matching a script can be stopped in (the audit of 2026-11-23, finding 4): the count
-- hook never fires inside C, so `("a"):rep(1e6):find("(.-)(.-)(.-)b")` held the Preview in the
-- native matcher for good. A long subject under a pattern that repeats goes through this port
-- of Lua's own matcher (lstrlib.c's `match`, `max_expand`, `min_expand`, captures, `%b`, `%f`,
-- back-references, anchors) instead: the same answers, and its loops are Lua's, so the time
-- limit stops a runaway like any other loop and names the script. Everything else - a plain
-- find, a pattern with no repetition, a subject of 8 KB or less - stays native.
do
  local sfind, smatch, sgmatch, sgsub, ssub, sbyte, schar = string.find, string.match, string.gmatch, string.gsub, string.sub, string.byte, string.char
  local LUA54 = _VERSION == 'Lua 5.4'
  local SMALL = 8192
  -- The tests set it (0: every repeating pattern through the port; huge: none), as `__wg_set_limits`.
  function __wg_set_pattern_small(arg) SMALL = tonumber(arg) or SMALL return '' end
  local POS = -2   -- a position capture
  local function classEnd(p, i)
    local c = ssub(p, i, i); i = i + 1
    if c == '%' then
      if i > #p then error('malformed pattern (ends with \'%\')', 3) end
      return i + 1
    elseif c == '[' then
      if ssub(p, i, i) == '^' then i = i + 1 end
      repeat
        if i > #p then error('malformed pattern (missing \']\')', 3) end
        local cc = ssub(p, i, i); i = i + 1
        if cc == '%' then i = i + 1 end
      until ssub(p, i, i) == ']'
      return i + 1
    end
    return i
  end
  local function classMatch(c, cl)
    local lo = cl:lower()
    local r
    if lo == 'a' then r = c:match('^%a') ~= nil
    elseif lo == 'c' then r = c:match('^%c') ~= nil
    elseif lo == 'd' then r = c:match('^%d') ~= nil
    elseif lo == 'g' then local b = sbyte(c) r = b > 32 and b < 127
    elseif lo == 'l' then r = c:match('^%l') ~= nil
    elseif lo == 'p' then r = c:match('^%p') ~= nil
    elseif lo == 's' then r = c:match('^%s') ~= nil
    elseif lo == 'u' then r = c:match('^%u') ~= nil
    elseif lo == 'w' then r = c:match('^%w') ~= nil
    elseif lo == 'x' then r = c:match('^%x') ~= nil
    else return cl == c end
    if cl:match('^%u') then return not r end
    return r
  end
  local function bracket(c, p, i, ec)   -- p[i] is '[', p[ec] is ']'
    local sig = true
    if ssub(p, i + 1, i + 1) == '^' then sig = false; i = i + 1 end
    i = i + 1
    while i < ec do
      local pc = ssub(p, i, i)
      if pc == '%' then
        i = i + 1
        if classMatch(c, ssub(p, i, i)) then return sig end
        i = i + 1
      elseif ssub(p, i + 1, i + 1) == '-' and i + 2 < ec then
        if sbyte(pc) <= sbyte(c) and sbyte(c) <= sbyte(p, i + 2) then return sig end
        i = i + 3
      else
        if pc == c then return sig end
        i = i + 1
      end
    end
    return not sig
  end
  local function single(ms, si, p, pi, ep)
    if si > ms.len then return false end
    local c = ssub(ms.src, si, si)
    local pc = ssub(p, pi, pi)
    if pc == '.' then return true
    elseif pc == '%' then return classMatch(c, ssub(p, pi + 1, pi + 1))
    elseif pc == '[' then return bracket(c, p, pi, ep - 1)
    else return pc == c end
  end
  local doMatch
  local function captureTo(ms, l)
    l = sbyte(l) - 48
    if l < 1 or l > ms.level or ms.capture[l].len == -1 then error('invalid capture index %' .. l, 0) end
    return l
  end
  local function capToClose(ms)
    for l = ms.level, 1, -1 do if ms.capture[l].len == -1 then return l end end
    error('invalid pattern capture', 0)
  end
  local function maxExpand(ms, si, p, pi, ep)
    local i = 0
    while single(ms, si + i, p, pi, ep) do i = i + 1 end
    while i >= 0 do
      local r = doMatch(ms, si + i, p, ep + 1)
      if r then return r end
      i = i - 1
    end
    return nil
  end
  local function minExpand(ms, si, p, pi, ep)
    while true do
      local r = doMatch(ms, si, p, ep + 1)
      if r then return r end
      if single(ms, si, p, pi, ep) then si = si + 1 else return nil end
    end
  end
  doMatch = function(ms, si, p, pi)
    ms.depth = ms.depth - 1
    if ms.depth == 0 then error('pattern too complex', 0) end
    while true do
      if pi > #p then ms.depth = ms.depth + 1 return si end
      local pc = ssub(p, pi, pi)
      if pc == '(' then
        local r
        local l = ms.level + 1
        if ssub(p, pi + 1, pi + 1) == ')' then
          ms.capture[l] = { init = si, len = POS }; ms.level = l
          r = doMatch(ms, si, p, pi + 2)
        else
          ms.capture[l] = { init = si, len = -1 }; ms.level = l
          r = doMatch(ms, si, p, pi + 1)
        end
        if not r then ms.level = ms.level - 1 end
        ms.depth = ms.depth + 1
        return r
      elseif pc == ')' then
        local l = capToClose(ms)
        ms.capture[l].len = si - ms.capture[l].init
        local r = doMatch(ms, si, p, pi + 1)
        if not r then ms.capture[l].len = -1 end
        ms.depth = ms.depth + 1
        return r
      elseif pc == '$' and pi == #p then
        ms.depth = ms.depth + 1
        if si == ms.len + 1 then return si end
        return nil
      elseif pc == '%' and ssub(p, pi + 1, pi + 1) == 'b' then
        local open, close = ssub(p, pi + 2, pi + 2), ssub(p, pi + 3, pi + 3)
        if close == '' then error('missing arguments to \'%b\'', 0) end
        if ssub(ms.src, si, si) ~= open then ms.depth = ms.depth + 1 return nil end
        local cont, k, found = 1, si + 1, nil
        while k <= ms.len do
          local c = ssub(ms.src, k, k)
          if c == close then cont = cont - 1; if cont == 0 then found = k + 1 break end
          elseif c == open then cont = cont + 1 end
          k = k + 1
        end
        if not found then ms.depth = ms.depth + 1 return nil end
        si = found; pi = pi + 4
      elseif pc == '%' and ssub(p, pi + 1, pi + 1) == 'f' then
        pi = pi + 2
        if ssub(p, pi, pi) ~= '[' then error('missing \'[\' after \'%f\' in pattern', 0) end
        local ep = classEnd(p, pi)
        local prev = si == 1 and '\0' or ssub(ms.src, si - 1, si - 1)
        local cur = si <= ms.len and ssub(ms.src, si, si) or '\0'
        if (not bracket(prev, p, pi, ep - 1)) and bracket(cur, p, pi, ep - 1) then pi = ep
        else ms.depth = ms.depth + 1 return nil end
      elseif pc == '%' and ssub(p, pi + 1, pi + 1):match('^%d') then
        local l = captureTo(ms, ssub(p, pi + 1, pi + 1))
        local cap = ssub(ms.src, ms.capture[l].init, ms.capture[l].init + ms.capture[l].len - 1)
        if ssub(ms.src, si, si + #cap - 1) == cap then si = si + #cap; pi = pi + 2
        else ms.depth = ms.depth + 1 return nil end
      else
        local ep = classEnd(p, pi)
        local epc = ssub(p, ep, ep)
        if epc == '?' then
          if single(ms, si, p, pi, ep) then
            local r = doMatch(ms, si + 1, p, ep + 1)
            if r then ms.depth = ms.depth + 1 return r end
          end
          pi = ep + 1
        elseif epc == '+' then
          local r = single(ms, si, p, pi, ep) and maxExpand(ms, si + 1, p, pi, ep) or nil
          ms.depth = ms.depth + 1
          return r
        elseif epc == '*' then
          local r = maxExpand(ms, si, p, pi, ep)
          ms.depth = ms.depth + 1
          return r
        elseif epc == '-' then
          local r = minExpand(ms, si, p, pi, ep)
          ms.depth = ms.depth + 1
          return r
        else
          if not single(ms, si, p, pi, ep) then ms.depth = ms.depth + 1 return nil end
          si = si + 1; pi = ep
        end
      end
    end
  end
  local function newMs(src) return { src = src, len = #src, level = 0, capture = {}, depth = 200 } end
  local function oneCapture(ms, i, s, e)
    if i > ms.level then
      if i == 1 then return ssub(ms.src, s, e - 1) end
      error('invalid capture index %' .. i, 0)
    end
    local c = ms.capture[i]
    if c.len == POS then return c.init end
    return ssub(ms.src, c.init, c.init + c.len - 1)
  end
  local function captures(ms, s, e, whole)
    local n = (ms.level == 0 and whole) and 1 or ms.level
    local out = {}
    for i = 1, n do out[i] = oneCapture(ms, i, s, e) end
    return out, n
  end
  -- Whether a pattern repeats anything (`*`, `+` or `-` after an item): one that does not is
  -- matched in time proportional to its subject, natively.
  local function repeats(p)
    local i, n = 1, #p
    if ssub(p, 1, 1) == '^' then i = 2 end
    while i <= n do
      local c = ssub(p, i, i)
      if c == '(' or c == ')' then i = i + 1
      elseif c == '%' and (ssub(p, i + 1, i + 1) == 'b') then i = i + 4
      elseif c == '%' and (ssub(p, i + 1, i + 1) == 'f') then i = classEnd(p, i + 2)
      elseif c == '$' and i == n then i = i + 1
      else
        local ok, ep = pcall(classEnd, p, i)
        if not ok then return true end
        local q = ssub(p, ep, ep)
        if q == '*' or q == '+' or q == '-' then return true end
        i = (q == '?') and ep + 1 or ep
      end
    end
    return false
  end
  local function risky(s, p, plain)
    return not plain and type(s) == 'string' and #s > SMALL and type(p) == 'string' and repeats(p)
  end
  local function startAt(init, len)
    init = tonumber(init) or 1
    if init < 0 then init = len + init + 1; if init < 1 then init = 1 end
    elseif init == 0 then init = 1 end
    return init
  end
  local function luaFind(s, p, init, find)
    local len = #s
    init = startAt(init, len)
    if init > len + 1 then return nil end
    local anchor = ssub(p, 1, 1) == '^'
    local pi = anchor and 2 or 1
    local si = init
    repeat
      local ms = newMs(s)
      local e = doMatch(ms, si, p, pi)
      if e then
        local caps, n = captures(ms, si, e, not find)
        if find then
          local out = { si, e - 1 }
          if ms.level > 0 then for i = 1, n do out[#out + 1] = caps[i] end end
          return unpack(out)
        end
        return unpack(caps, 1, n)
      end
      si = si + 1
    until anchor or si > len + 1
    return nil
  end
  string.find = function(s, p, init, plain)
    if type(s) == 'number' then s = tostring(s) end
    if type(p) == 'number' then p = tostring(p) end
    if not risky(s, p, plain) then return sfind(s, p, init, plain) end
    return luaFind(s, p, init, true)
  end
  string.match = function(s, p, init)
    if type(s) == 'number' then s = tostring(s) end
    if type(p) == 'number' then p = tostring(p) end
    if not risky(s, p, false) then return smatch(s, p, init) end
    return luaFind(s, p, init, false)
  end
  string.gmatch = function(s, p, init)
    if type(s) == 'number' then s = tostring(s) end
    if type(p) == 'number' then p = tostring(p) end
    if not risky(s, p, false) then return sgmatch(s, p, init) end
    local si, last = startAt(init, #s), nil
    return function()
      while si <= #s + 1 do
        local ms = newMs(s)
        local e = doMatch(ms, si, p, 1)
        if e and not (LUA54 and e == last) then
          local caps, n = captures(ms, si, e, true)
          if LUA54 then si = e; last = e elseif e == si then si = si + 1 else si = e end
          return unpack(caps, 1, n)
        end
        si = si + 1
      end
      return nil
    end
  end
  string.gsub = function(s, p, repl, maxN)
    if type(s) == 'number' then s = tostring(s) end
    if type(p) == 'number' then p = tostring(p) end
    if not risky(s, p, false) then return sgsub(s, p, repl, maxN) end
    local tr = type(repl)
    if tr == 'number' then repl = tostring(repl); tr = 'string' end
    if tr ~= 'string' and tr ~= 'table' and tr ~= 'function' then error("bad argument #3 to 'gsub' (string/function/table expected)", 2) end
    local anchor = ssub(p, 1, 1) == '^'
    local pi = anchor and 2 or 1
    maxN = maxN and tonumber(maxN) or (#s + 1)
    local out, si, n, last = {}, 1, 0, nil
    local function add(ms, e)
      local whole = ssub(s, si, e - 1)
      local caps = captures(ms, si, e, true)
      local v
      if tr == 'string' then
        v = sgsub(repl, '%%(.)', function(d)
          if d == '%' then return '%' end
          if not d:match('^%d') then error("invalid use of '%' in replacement string", 0) end
          if d == '0' then return whole end
          return tostring(oneCapture(ms, tonumber(d), si, e))
        end)
      else
        if tr == 'table' then v = repl[caps[1]] else v = repl(unpack(caps)) end
        if v == nil or v == false then v = whole
        elseif type(v) ~= 'string' and type(v) ~= 'number' then error('invalid replacement value (a ' .. type(v) .. ')', 0)
        else v = tostring(v) end
      end
      out[#out + 1] = v
    end
    -- lstrlib.c's `str_gsub` loop, as each version has it.
    while n < maxN do
      local ms = newMs(s)
      local e = doMatch(ms, si, p, pi)
      if LUA54 then
        if e and e ~= last then n = n + 1; add(ms, e); si = e; last = e
        elseif si <= #s then out[#out + 1] = ssub(s, si, si); si = si + 1
        else break end
      else
        if e then n = n + 1; add(ms, e) end
        if e and e > si then si = e
        elseif si <= #s then out[#out + 1] = ssub(s, si, si); si = si + 1
        else break end
      end
      if anchor then break end
    end
    if si <= #s then out[#out + 1] = ssub(s, si) end
    return table.concat(out), n
  end
end

------------------------------------------------------------------------------- JSON
local json = {}
do
  local ARRAY = {}
  -- Keep JSON nulls in arrays: Lua nil would remove the slot and shift later values.
  local NULL = {}
  json.array = function(t) return setmetatable(t or {}, ARRAY) end
  local esc = { ['"'] = '\\"', ['\\'] = '\\\\', ['\b'] = '\\b', ['\f'] = '\\f', ['\n'] = '\\n', ['\r'] = '\\r', ['\t'] = '\\t' }
  local function str(s) return '"' .. s:gsub('[%c"\\]', function(c) return esc[c] or string.format('\\u%04x', c:byte()) end) .. '"' end
  local enc
  -- A table already on the way down is a cycle: null there. The depth is only a last guard
  -- (Static 2026-11-23: it was 12, and a mod's UI nested five elements deep - the Horizontal
  -- Compass's letters, in a strip in a clipped viewport in its frame - had its props sent as null).
  local onPath = {}
  enc = function(v, out, depth)
    local t = type(v)
    if v == nil or v == NULL then out[#out + 1] = 'null'
    elseif t == 'boolean' then out[#out + 1] = v and 'true' or 'false'
    elseif t == 'number' then
      if v ~= v or v == huge or v == -huge then out[#out + 1] = 'null'
      elseif v == floor(v) and v > -1e15 and v < 1e15 then out[#out + 1] = string.format('%d', v)
      else out[#out + 1] = string.format('%.10g', v) end
    elseif t == 'string' then out[#out + 1] = str(v)
    elseif t == 'table' then
      if depth > 200 or onPath[v] then out[#out + 1] = 'null' return end
      onPath[v] = true
      if getmetatable(v) == ARRAY or v[1] ~= nil then
        out[#out + 1] = '['
        for i = 1, #v do if i > 1 then out[#out + 1] = ',' end enc(v[i], out, depth + 1) end
        out[#out + 1] = ']'
      else
        out[#out + 1] = '{'
        local first = true
        for k, x in pairs(v) do
          if type(k) == 'string' or type(k) == 'number' then
            if not first then out[#out + 1] = ',' end
            first = false
            out[#out + 1] = str(tostring(k)); out[#out + 1] = ':'; enc(x, out, depth + 1)
          end
        end
        out[#out + 1] = '}'
      end
      onPath[v] = nil
    else out[#out + 1] = 'null' end
  end
  json.encode = function(v)
    local out = {}
    local ok, err = pcall(enc, v, out, 0)
    if not ok then for k in pairs(onPath) do onPath[k] = nil end error(err, 0) end
    return table.concat(out)
  end

  local function utf8(n)
    if n < 0x80 then return string.char(n) end
    if n < 0x800 then return string.char(0xC0 + floor(n / 64), 0x80 + n % 64) end
    if n < 0x10000 then return string.char(0xE0 + floor(n / 4096), 0x80 + floor(n / 64) % 64, 0x80 + n % 64) end
    return string.char(0xF0 + floor(n / 262144), 0x80 + floor(n / 4096) % 64, 0x80 + floor(n / 64) % 64, 0x80 + n % 64)
  end
  -- The host's own reader (Static 2026-11-24, "cut the OpenMW Lua round-trip latency"): the C
  -- string functions taken before the scripts' safe ones replace them (`string.find` with a
  -- repeating pattern on a long string runs a matcher in Lua, to keep a mod's pattern from running
  -- past the time limit; these patterns are fixed and linear, and on a frame of 300 actors that
  -- matcher was 90 of a step's 98 ms), and bytes compared rather than one-character strings made.
  -- Strict (code audit 2026-12-27): the ':' and ',' between members, the closing bracket, the
  -- escapes (a \u pair of surrogates is one character; a lone one, a bad hex digit or an unknown
  -- escape is refused), the numbers' own form, and nothing but white space after the value.
  -- A mod's config file that is not JSON was taken in part before; now it is refused.
  local find, sub, byte = RAW_FIND, RAW_SUB, RAW_BYTE
  local ESC = { b = '\b', f = '\f', n = '\n', r = '\r', t = '\t', ['"'] = '"', ['\\'] = '\\', ['/'] = '/' }
  json.decode = function(s)
    local i, n = 1, #s
    local function bad(what) error('JSON: ' .. what .. ' at ' .. i) end
    local function ws() i = find(s, '[^ \t\r\n]', i) or n + 1 end
    local function hex4(at)
      local h = sub(s, at, at + 3)
      if not find(h, '^%x%x%x%x$') then i = at bad('bad \\u escape') end
      return tonumber(h, 16)
    end
    local val
    local function strv()
      local out, j = nil, i + 1
      while true do
        local k = find(s, '["\\]', j)
        if not k then bad('unterminated string') end
        local piece = sub(s, j, k - 1)
        if byte(s, k) == 34 then
          i = k + 1
          if out then out[#out + 1] = piece return table.concat(out) end
          return piece
        end
        out = out or {}
        out[#out + 1] = piece
        local e = sub(s, k + 1, k + 1)
        if e == 'u' then
          local c = hex4(k + 2) j = k + 6
          if c >= 0xD800 and c <= 0xDBFF then
            -- A high surrogate takes the low one after it: one character past U+FFFF.
            if sub(s, j, j + 1) ~= '\\u' then i = k bad('lone surrogate') end
            local lo = hex4(j + 2)
            if lo < 0xDC00 or lo > 0xDFFF then i = k bad('lone surrogate') end
            c = 0x10000 + (c - 0xD800) * 1024 + (lo - 0xDC00) j = j + 6
          elseif c >= 0xDC00 and c <= 0xDFFF then i = k bad('lone surrogate') end
          out[#out + 1] = utf8(c)
        elseif e == '' then bad('unterminated string')
        elseif ESC[e] then out[#out + 1] = ESC[e] j = k + 2
        else i = k bad('bad escape \\' .. e) end
      end
    end
    -- A number as JSON writes one: -? (0 | [1-9][0-9]*) (. [0-9]+)? ([eE] [-+]? [0-9]+)?
    local function digits(p) return find(s, '[^0-9]', p) or n + 1 end
    local function num()
      local a, p = i, i
      if byte(s, p) == 45 then p = p + 1 end
      local c = byte(s, p)
      if c == 48 then p = p + 1
      elseif c and c >= 49 and c <= 57 then p = digits(p)
      else bad(c and ('unexpected ' .. sub(s, i, i)) or 'unexpected end') end
      if byte(s, p) == 46 then local q = digits(p + 1) if q == p + 1 then i = p bad('bad number') end p = q end
      c = byte(s, p)
      if c == 101 or c == 69 then
        p = p + 1 c = byte(s, p)
        if c == 43 or c == 45 then p = p + 1 end
        local q = digits(p) if q == p then i = p bad('bad number') end p = q
      end
      i = p
      return tonumber(sub(s, a, p - 1))
    end
    val = function(inArray)
      ws()
      local c = byte(s, i)
      if c == 123 then
        local t = {} i = i + 1 ws()
        if byte(s, i) == 125 then i = i + 1 return t end
        while true do
          if byte(s, i) ~= 34 then bad('expected a key') end
          local k = strv() ws()
          if byte(s, i) ~= 58 then bad("expected ':'") end
          i = i + 1
          t[k] = val(false) ws()
          local d = byte(s, i)
          if d == 125 then i = i + 1 return t end
          if d ~= 44 then bad("expected ',' or '}'") end
          i = i + 1 ws()
        end
      elseif c == 91 then
        local t = json.array() i = i + 1 ws()
        if byte(s, i) == 93 then i = i + 1 return t end
        local len = 0
        while true do
          len = len + 1
          rawset(t, len, val(true))
          ws()
          local d = byte(s, i)
          if d == 93 then i = i + 1 return t end
          if d ~= 44 then bad("expected ',' or ']'") end
          i = i + 1
        end
      elseif c == 34 then return strv()
      elseif c == 116 and sub(s, i, i + 3) == 'true' then i = i + 4 return true
      elseif c == 102 and sub(s, i, i + 4) == 'false' then i = i + 5 return false
      elseif c == 110 and sub(s, i, i + 3) == 'null' then i = i + 4 return inArray and NULL or nil
      else return num() end
    end
    local v = val()
    ws()
    if i <= n then bad('unexpected ' .. sub(s, i, i)) end
    return v
  end
end

------------------------------------------------------------------------- the scene
-- What the page sent (kept between frames), and what the scripts did this frame.
local S = {
  objects = {}, player = { pos = { 0, 0, 0 }, yaw = 0, cell = { name = '', ext = true, gx = 0, gy = 0 } },
  hour = 12, day = 16, month = 7, year = 427, weather = 0, weathers = {}, content = {}, contentIndex = {}, globals = {}, actors = {},
  sounds = {}, musicPlaying = false, mwlocals = {}, files = {}, sim = 0, real = 0, dt = 0, journal = {}, keysDown = {}, exteriorsSeen = {},
  anims = {}, vfx = {},
  gmst = {},
  controls = {}, aiOff = {}, ctlSent = {},
  -- The clock's scales and pauses (world.setSimulationTimeScale, setGameTimeScale, pause), the
  -- real frame's length, the install's difficulty, and the records world.createRecord made.
  simScale = 1, gameScale = 30, rdt = 0, paused = {}, difficulty = 0, created = {},
}
local OUT, LOG = {}, {}
local current          -- the script running now
-- A window drawn again (`k = 'ui'`) replaces the one already waiting for the same element, so
-- a script that updates its parts many times a frame sends the window once.
local function emit(e)
  if e.k == 'ui' then for i = #OUT, 1, -1 do local o = OUT[i] if o.k == 'ui' and o.id == e.id then OUT[i] = e return end end end
  OUT[#OUT + 1] = e
end
local said = {}
local function log(kind, path, text) LOG[#LOG + 1] = { kind = kind, path = path or (current and current.path) or '', text = tostring(text) } end
local function once(key, kind, text) if not said[key] then said[key] = true log(kind, nil, text) end end
local function obj_of(key) return key == 'player' and S.player or S.objects[key] end

---------------------------------------------------------------------------- util
local util = {}
local V3, V2, T = {}, {}, {}
V3.__index, V2.__index, T.__index = V3, V2, T
local function v3(x, y, z) return setmetatable({ x = x or 0, y = y or 0, z = z or 0 }, V3) end
local function v2(x, y) return setmetatable({ x = x or 0, y = y or 0 }, V2) end
V3.__add = function(a, b) return v3(a.x + b.x, a.y + b.y, a.z + b.z) end
V3.__sub = function(a, b) return v3(a.x - b.x, a.y - b.y, a.z - b.z) end
V3.__mul = function(a, b)
  if type(a) == 'number' then return v3(b.x * a, b.y * a, b.z * a) end
  if type(b) == 'number' then return v3(a.x * b, a.y * b, a.z * b) end
  return a.x * b.x + a.y * b.y + a.z * b.z
end
V3.__div = function(a, b) return v3(a.x / b, a.y / b, a.z / b) end
V3.__unm = function(a) return v3(-a.x, -a.y, -a.z) end
V3.__eq = function(a, b) return a.x == b.x and a.y == b.y and a.z == b.z end
V3.__tostring = function(a) return string.format('(%g, %g, %g)', a.x, a.y, a.z) end
function V3:length() return math.sqrt(self.x * self.x + self.y * self.y + self.z * self.z) end
function V3:length2() return self.x * self.x + self.y * self.y + self.z * self.z end
function V3:normalize() local l = self:length() if l == 0 then return v3(0, 0, 0), 0 end return self / l, l end
function V3:dot(b) return self.x * b.x + self.y * b.y + self.z * b.z end
function V3:cross(b) return v3(self.y * b.z - self.z * b.y, self.z * b.x - self.x * b.z, self.x * b.y - self.y * b.x) end
function V3:ewMul(b) return v3(self.x * b.x, self.y * b.y, self.z * b.z) end
function V3:ewDiv(b) return v3(self.x / b.x, self.y / b.y, self.z / b.z) end
V3.emul, V3.ediv = V3.ewMul, V3.ewDiv
function V3:xy() return v2(self.x, self.y) end
V2.__add = function(a, b) return v2(a.x + b.x, a.y + b.y) end
V2.__sub = function(a, b) return v2(a.x - b.x, a.y - b.y) end
V2.__mul = function(a, b)
  if type(a) == 'number' then return v2(b.x * a, b.y * a) end
  if type(b) == 'number' then return v2(a.x * b, a.y * b) end
  return a.x * b.x + a.y * b.y
end
V2.__div = function(a, b) return v2(a.x / b, a.y / b) end
V2.__unm = function(a) return v2(-a.x, -a.y) end
V2.__eq = function(a, b) return a.x == b.x and a.y == b.y end
V2.__tostring = function(a) return string.format('(%g, %g)', a.x, a.y) end
function V2:length() return math.sqrt(self.x * self.x + self.y * self.y) end
function V2:length2() return self.x * self.x + self.y * self.y end
function V2:normalize() local l = self:length() if l == 0 then return v2(0, 0), 0 end return self / l, l end
function V2:dot(b) return self.x * b.x + self.y * b.y end
-- Element by element (Static's mods, 2026-11-23: HUD Markers' `ediv`, Rituals' `emul`).
function V2:emul(b) return v2(self.x * b.x, self.y * b.y) end
function V2:ediv(b) return v2(self.x / b.x, self.y / b.y) end
function V2:rotate(a) local c, s = math.cos(a), math.sin(a) return v2(self.x * c - self.y * s, self.x * s + self.y * c) end
util.vector3, util.vector2 = v3, v2
util.vector4 = function(x, y, z, w) return { x = x, y = y, z = z, w = w } end
util.clamp = function(v, lo, hi) return v < lo and lo or (v > hi and hi or v) end
util.round = function(v) return v >= 0 and floor(v + 0.5) or -floor(-v + 0.5) end
util.remap = function(v, a, b, c, d) return c + (v - a) * (d - c) / (b - a) end
util.normalizeAngle = function(a) local f = a / (2 * math.pi) + 0.5 return (f - floor(f) - 0.5) * 2 * math.pi end
-- Colors, with OpenMW's methods (asHex, asRgb, asRgba).
local Color = {}
Color.__index = Color
local function color(r, g, b, a) return setmetatable({ r = r, g = g, b = b, a = a or 1 }, Color) end
local function byte(x) return math.max(0, math.min(255, floor((x or 0) * 255 + 0.5))) end
function Color:asHex() return string.format('%02x%02x%02x', byte(self.r), byte(self.g), byte(self.b)) end
function Color:asRgb() return v3(self.r, self.g, self.b) end
function Color:asRgba() return { self.r, self.g, self.b, self.a } end
Color.__tostring = function(c) return string.format('(%g, %g, %g, %g)', c.r, c.g, c.b, c.a) end
Color.__eq = function(a, b) return a.r == b.r and a.g == b.g and a.b == b.b and a.a == b.a end
util.color = {
  rgb = function(r, g, b) return color(r, g, b, 1) end,
  rgba = function(r, g, b, a) return color(r, g, b, a) end,
  hex = function(h) local n = tonumber(h, 16) or 0 return color(floor(n / 65536) % 256 / 255, floor(n / 256) % 256 / 255, n % 256 / 255, 1) end,
  commaString = function(s)
    local r, g, b = tostring(s or ''):match('(%d+)%s*,%s*(%d+)%s*,%s*(%d+)')
    return color((tonumber(r) or 255) / 255, (tonumber(g) or 255) / 255, (tonumber(b) or 255) / 255, 1)
  end,
}
-- Transforms: 3x3 rows and a move. rotateZ(a) turns +y toward +x, as Morrowind's yaw.
local function tf(m, o) return setmetatable({ m = m, o = o or v3(0, 0, 0) }, T) end
local function rotm(axis, a)
  local c, s = math.cos(a), math.sin(a)
  if axis == 'x' then return { 1, 0, 0, 0, c, -s, 0, s, c } end
  if axis == 'y' then return { c, 0, s, 0, 1, 0, -s, 0, c } end
  return { c, s, 0, -s, c, 0, 0, 0, 1 }
end
local function mm(a, b)
  local r = {}
  for i = 0, 2 do for j = 0, 2 do r[i * 3 + j + 1] = a[i * 3 + 1] * b[j + 1] + a[i * 3 + 2] * b[3 + j + 1] + a[i * 3 + 3] * b[6 + j + 1] end end
  return r
end
local function mv(m, v) return v3(m[1] * v.x + m[2] * v.y + m[3] * v.z, m[4] * v.x + m[5] * v.y + m[6] * v.z, m[7] * v.x + m[8] * v.y + m[9] * v.z) end
T.__mul = function(a, b)
  if getmetatable(b) == T then return tf(mm(a.m, b.m), mv(a.m, b.o) + a.o) end
  return mv(a.m, b) + a.o
end
function T:apply(v) return self * v end
function T:inverse() local m = self.m local t = { m[1], m[4], m[7], m[2], m[5], m[8], m[3], m[6], m[9] } return tf(t, -mv(t, self.o)) end
function T:getYaw() return atan2(self.m[2], self.m[5]) end
function T:getPitch() return math.asin(util.clamp(-self.m[8], -1, 1)) end
function T:getAnglesZYX() return self:getYaw(), self:getPitch(), 0 end
local ID = { 1, 0, 0, 0, 1, 0, 0, 0, 1 }
util.transform = {
  identity = tf(ID),
  move = function(x, y, z) if type(x) == 'table' then return tf(ID, v3(x.x, x.y, x.z)) end return tf(ID, v3(x, y, z)) end,
  scale = function(x, y, z) if type(x) == 'table' then x, y, z = x.x, x.y, x.z end return tf({ x, 0, 0, 0, y or x, 0, 0, 0, z or x }) end,
  rotateX = function(a) return tf(rotm('x', a)) end,
  rotateY = function(a) return tf(rotm('y', a)) end,
  rotateZ = function(a) return tf(rotm('z', a)) end,
  rotate = function(a, axis) return tf(rotm('z', a)) end,
}
util.makeReadOnly = function(t) return setmetatable({}, { __index = t, __newindex = function() error('read-only table', 2) end }) end
util.makeStrictReadOnly = util.makeReadOnly
-- Bitwise operations as OpenMW's (`LuaUtil::initUtilPackage`): on unsigned 32-bit integers, any
-- number of arguments for and/or/xor. Bit by bit, so the same on LuaJIT and on Lua 5.4.
do
local TWO32 = 4294967296
local function u32(x) x = tonumber(x) or 0 x = x >= 0 and floor(x) or -floor(-x) return x % TWO32 end
local function bitop(a, b, keep)
  local r, p = 0, 1
  for _ = 1, 32 do
    local x, y = a % 2, b % 2
    if keep(x, y) then r = r + p end
    a, b, p = (a - x) / 2, (b - y) / 2, p * 2
  end
  return r
end
local function bitFold(keep)
  return function(a, ...)
    local r = u32(a)
    for i = 1, select('#', ...) do r = bitop(r, u32((select(i, ...))), keep) end
    return r
  end
end
util.bitAnd = bitFold(function(x, y) return x == 1 and y == 1 end)
util.bitOr = bitFold(function(x, y) return x == 1 or y == 1 end)
util.bitXor = bitFold(function(x, y) return x ~= y end)
util.bitNot = function(a) return TWO32 - 1 - u32(a) end
-- util.box: an immutable box from a transform (its move the center, its scale the half sizes,
-- its rotation the box's), or from a center and half sizes, as OpenMW's overloads take.
local boxData = setmetatable({}, { __mode = 'k' })
local Box = {}
Box.__index = function(b, k) return boxData[b][k] end
Box.__newindex = function() error('Box is immutable', 2) end
Box.__tostring = function(b) local d = boxData[b] return 'Box{center=' .. tostring(d.center) .. ', halfSize=' .. tostring(d.halfSize) .. '}' end
Box.__eq = function(a, b) return a.center == b.center and a.halfSize == b.halfSize end
util.box = function(a, b)
  local t
  if getmetatable(a) == T then t = a
  elseif type(a) == 'table' and type(b) == 'table' then t = util.transform.move(a) * util.transform.scale(b)
  else error('util.box: a transform, or a center and half sizes', 2) end
  local m = t.m
  local hs = v3(math.sqrt(m[1] * m[1] + m[4] * m[4] + m[7] * m[7]), math.sqrt(m[2] * m[2] + m[5] * m[5] + m[8] * m[8]), math.sqrt(m[3] * m[3] + m[6] * m[6] + m[9] * m[9]))
  local vs = {}
  -- The eight corners, the box's rotation taken into account.
  for _, c in ipairs({ { -1, -1, -1 }, { 1, -1, -1 }, { 1, 1, -1 }, { -1, 1, -1 }, { -1, -1, 1 }, { 1, -1, 1 }, { 1, 1, 1 }, { -1, 1, 1 } }) do
    vs[#vs + 1] = t * v3(c[1], c[2], c[3])
  end
  local box = setmetatable({}, Box)
  boxData[box] = { center = t.o, halfSize = hs, transform = t, vertices = vs }
  return box
end
end
-- Text only, as OpenMW compiles scripts (`load_mode::text`): a precompiled chunk starts with
-- ESC (27), and LuaJIT runs its bytecode unverified - a crafted one reaches native code. The
-- code runs in the table it is given (an empty one when none: never the host's globals).
local function textOnly(s) return type(s) == 'string' and s:byte(1) ~= 27 end
util.loadCode = function(code, env)
  if not textOnly(code) then return nil, 'only Lua source is loaded: precompiled chunks are refused' end
  if type(env) ~= 'table' then env = {} end
  if setfenv and loadstring then
    local f, e = loadstring(code, '=loadCode')
    if f then setfenv(f, env) end
    return f, e
  end
  return load(code, '=loadCode', 't', env)
end

------------------------------------------------------------------------- objects
local objects = {}                -- key -> handle
local Obj = {}
local TYPES, types = {}, {}
local function handle(key) if key == nil then return nil end local o = objects[key] if not o then o = setmetatable({ __key = key }, Obj) objects[key] = o end return o end
local function keyOf(o) return type(o) == 'table' and rawget(o, '__key') or nil end
local function data(o) return obj_of(keyOf(o)) end
local function needGlobal(what)
  if current and current.ctx ~= 'global' then error(what .. ' can only be used from a global script', 3) end
end
local Cell = {}
Cell.__index = Cell
local function cellOf(c)
  if not c then return nil end
  local ext = c.ext ~= false
  return setmetatable({ name = c.name or '', id = ext and ('#' .. (c.gx or 0) .. ',' .. (c.gy or 0)) or string.lower(c.name or ''), isExterior = ext,
    gridX = c.gx or 0, gridY = c.gy or 0, region = c.region or '', hasWater = true, hasSky = ext, worldSpaceId = ext and 'sys::default' or string.lower(c.name or '') }, Cell)
end
Cell.__eq = function(a, b) return a.id == b.id end
function Cell:hasTag(t) return false end
function Cell:isInSameSpace(o) local c = o.cell return c ~= nil and (c.isExterior and self.isExterior or c.id == self.id) end
function Cell:getAll(t)
  local out = {}
  for k, d in pairs(S.objects) do
    local c = d.cell
    if c and not d.gone and ((self.isExterior and c.ext ~= false and c.gx == self.gridX and c.gy == self.gridY) or (not self.isExterior and c.ext == false and string.lower(c.name or '') == self.id)) then
      local o = handle(k)
      if not t or t.objectIsInstance(o) then out[#out + 1] = o end
    end
  end
  return out
end

local props = {
  position = function(d) local p = d.pos or { 0, 0, 0 } return v3(p[1], p[2], p[3]) end,
  rotation = function(d) local r = d.rot or { 0, 0, d.yaw or 0 } return util.transform.rotateZ(r[3] or 0) * util.transform.rotateY(r[2] or 0) * util.transform.rotateX(r[1] or 0) end,
  scale = function(d) return d.scale or 1 end,
  recordId = function(d, k) return k == 'player' and 'player' or d.id end,
  id = function(d, k) return k end,
  enabled = function(d) return d.enabled ~= false and not d.gone end,
  count = function(d) return d.count or 1 end,
  cell = function(d) return cellOf(d.cell) end,
  type = function(d, k) return TYPES[k == 'player' and 'PLAYER' or (d.tag or '')] or TYPES[''] end,
  contentFile = function() return nil end,
  parentContainer = function() return nil end,
  startingPosition = function(d) local p = d.start or d.pos or { 0, 0, 0 } return v3(p[1], p[2], p[3]) end,
  globalVariable = function() return nil end,
  ownerFactionId = function() return nil end,
  -- Who owns it (OpenMW 0.49's `owner`): no one, in the preview.
  owner = function() return { recordId = nil, factionId = nil, factionRank = nil } end,
}
Obj.__index = function(o, name)
  local k = rawget(o, '__key')
  local p = props[name]
  if p then return p(obj_of(k) or {}, k) end
  return Obj[name]
end
Obj.__newindex = function(o, name, v)
  if name == 'enabled' then
    needGlobal('enabled')
    local k = rawget(o, '__key')
    local d = obj_of(k)
    if d then d.enabled = v and true or false end
    emit({ k = 'enable', key = k, on = v and true or false })
    return
  end
  error('cannot set ' .. tostring(name) .. ' on a game object', 2)
end
Obj.__eq = function(a, b) return rawget(a, '__key') == rawget(b, '__key') end
Obj.__tostring = function(o) local d = data(o) or {} return 'object ' .. tostring(rawget(o, '__key')) .. ' (' .. tostring(d.id) .. ')' end
function Obj:isValid() local d = data(self) return d ~= nil and not d.gone end
function Obj:teleport(cell, pos, opt)
  needGlobal('teleport')
  local k = rawget(self, '__key')
  local name = type(cell) == 'table' and cell.name or cell
  local ext = type(cell) == 'table' and cell.isExterior or (name == nil or name == '')
  local rz
  if type(opt) == 'table' and opt.rotation then rz = opt.rotation:getYaw() elseif getmetatable(opt) == T then rz = opt:getYaw() end
  local d = obj_of(k)
  if not d then return end
  if k == 'player' then emit({ k = 'teleportPlayer', cell = name, pos = { pos.x, pos.y, pos.z } }) return end
  local gx, gy = floor(pos.x / 8192), floor(pos.y / 8192)
  d.pos = { pos.x, pos.y, pos.z }
  if rz then d.rot = { 0, 0, rz } end
  d.cell = { name = name or '', ext = ext, gx = gx, gy = gy }
  if d.loose then
    d.loose = nil
    emit({ k = 'create', key = k, id = d.id, cell = ext and '' or name, pos = d.pos, rz = rz or 0, count = d.count })
  else
    -- `by`: the script, so the page can say who moved an actor (its AI walks it too).
    emit({ k = 'place', key = k, pos = d.pos, rz = rz, by = current and current.path or nil })
  end
end
function Obj:setScale(s) needGlobal('setScale') local k = rawget(self, '__key') local d = obj_of(k) if d then d.scale = s end emit({ k = 'place', key = k, scale = s }) end
function Obj:remove(n) needGlobal('remove') local k = rawget(self, '__key') local d = obj_of(k) if d then d.gone = true end emit({ k = 'remove', key = k }) end
function Obj:split(n) return self end
local inventoryOf
function Obj:moveInto(inv)
  needGlobal('moveInto')
  local k = rawget(self, '__key')
  local d = obj_of(k)
  if not d then return end
  local owner = rawget(inv, '__owner')
  local a = S.actors[owner] or {}
  S.actors[owner] = a
  a.items = a.items or {}
  a.items[d.id] = (a.items[d.id] or 0) + (d.count or 1)
  emit({ k = 'inv', key = owner, id = d.id, n = d.count or 1 })
  if not d.loose then emit({ k = 'remove', key = k }) end
  d.gone = true
end
local activate
function Obj:activateBy(actor) activate(rawget(self, '__key'), keyOf(actor) or 'player') end
local sendLocal, objectByFormId
function Obj:sendEvent(name, d) sendLocal(rawget(self, '__key'), name, d) end
local addScript, hasScript, removeScript
function Obj:addScript(path, d) needGlobal('addScript') addScript(path, rawget(self, '__key'), d) end
function Obj:hasScript(path) return hasScript(path, rawget(self, '__key')) end
function Obj:removeScript(path) needGlobal('removeScript') removeScript(path, rawget(self, '__key')) end
function Obj:setSaveState() end
function Obj:getBoundingBox() local p = props.position(data(self) or {}) return { center = p, halfSize = v3(64, 64, 64), vertices = {} } end

-- core.magic.EFFECT_TYPE: OpenMW's magic effect ids (resources/lua_api/openmw/core.lua).
local MAGIC_EFFECTS = { WaterBreathing = 'waterbreathing', SwiftSwim = 'swiftswim', WaterWalking = 'waterwalking', Shield = 'shield', FireShield = 'fireshield', LightningShield = 'lightningshield', FrostShield = 'frostshield', Burden = 'burden', Feather = 'feather', Jump = 'jump', Levitate = 'levitate', SlowFall = 'slowfall', Lock = 'lock', Open = 'open', FireDamage = 'firedamage', ShockDamage = 'shockdamage', FrostDamage = 'frostdamage', DrainAttribute = 'drainattribute', DrainHealth = 'drainhealth', DrainMagicka = 'drainmagicka', DrainFatigue = 'drainfatigue', DrainSkill = 'drainskill', DamageAttribute = 'damageattribute', DamageHealth = 'damagehealth', DamageMagicka = 'damagemagicka', DamageFatigue = 'damagefatigue', DamageSkill = 'damageskill', Poison = 'poison', WeaknessToFire = 'weaknesstofire', WeaknessToFrost = 'weaknesstofrost', WeaknessToShock = 'weaknesstoshock', WeaknessToMagicka = 'weaknesstomagicka', WeaknessToCommonDisease = 'weaknesstocommondisease', WeaknessToBlightDisease = 'weaknesstoblightdisease', WeaknessToCorprusDisease = 'weaknesstocorprusdisease', WeaknessToPoison = 'weaknesstopoison', WeaknessToNormalWeapons = 'weaknesstonormalweapons', DisintegrateWeapon = 'disintegrateweapon', DisintegrateArmor = 'disintegratearmor', Invisibility = 'invisibility', Chameleon = 'chameleon', Light = 'light', Sanctuary = 'sanctuary', NightEye = 'nighteye', Charm = 'charm', Paralyze = 'paralyze', Silence = 'silence', Blind = 'blind', Sound = 'sound', CalmHumanoid = 'calmhumanoid', CalmCreature = 'calmcreature', FrenzyHumanoid = 'frenzyhumanoid', FrenzyCreature = 'frenzycreature', DemoralizeHumanoid = 'demoralizehumanoid', DemoralizeCreature = 'demoralizecreature', RallyHumanoid = 'rallyhumanoid', RallyCreature = 'rallycreature', Dispel = 'dispel', Soultrap = 'soultrap', Telekinesis = 'telekinesis', Mark = 'mark', Recall = 'recall', DivineIntervention = 'divineintervention', AlmsiviIntervention = 'almsiviintervention', DetectAnimal = 'detectanimal', DetectEnchantment = 'detectenchantment', DetectKey = 'detectkey', SpellAbsorption = 'spellabsorption', Reflect = 'reflect', CureCommonDisease = 'curecommondisease', CureBlightDisease = 'cureblightdisease', CureCorprusDisease = 'curecorprusdisease', CurePoison = 'curepoison', CureParalyzation = 'cureparalyzation', RestoreAttribute = 'restoreattribute', RestoreHealth = 'restorehealth', RestoreMagicka = 'restoremagicka', RestoreFatigue = 'restorefatigue', RestoreSkill = 'restoreskill', FortifyAttribute = 'fortifyattribute', FortifyHealth = 'fortifyhealth', FortifyMagicka = 'fortifymagicka', FortifyFatigue = 'fortifyfatigue', FortifySkill = 'fortifyskill', FortifyMaximumMagicka = 'fortifymaximummagicka', AbsorbAttribute = 'absorbattribute', AbsorbHealth = 'absorbhealth', AbsorbMagicka = 'absorbmagicka', AbsorbFatigue = 'absorbfatigue', AbsorbSkill = 'absorbskill', ResistFire = 'resistfire', ResistFrost = 'resistfrost', ResistShock = 'resistshock', ResistMagicka = 'resistmagicka', ResistCommonDisease = 'resistcommondisease', ResistBlightDisease = 'resistblightdisease', ResistCorprusDisease = 'resistcorprusdisease', ResistPoison = 'resistpoison', ResistNormalWeapons = 'resistnormalweapons', ResistParalysis = 'resistparalysis', RemoveCurse = 'removecurse', TurnUndead = 'turnundead', SummonScamp = 'summonscamp', SummonClannfear = 'summonclannfear', SummonDaedroth = 'summondaedroth', SummonDremora = 'summondremora', SummonAncestralGhost = 'summonancestralghost', SummonSkeletalMinion = 'summonskeletalminion', SummonBonewalker = 'summonbonewalker', SummonGreaterBonewalker = 'summongreaterbonewalker', SummonBonelord = 'summonbonelord', SummonWingedTwilight = 'summonwingedtwilight', SummonHunger = 'summonhunger', SummonGoldenSaint = 'summongoldensaint', SummonFlameAtronach = 'summonflameatronach', SummonFrostAtronach = 'summonfrostatronach', SummonStormAtronach = 'summonstormatronach', FortifyAttack = 'fortifyattack', CommandCreature = 'commandcreature', CommandHumanoid = 'commandhumanoid', BoundDagger = 'bounddagger', BoundLongsword = 'boundlongsword', BoundMace = 'boundmace', BoundBattleAxe = 'boundbattleaxe', BoundSpear = 'boundspear', BoundLongbow = 'boundlongbow', ExtraSpell = 'extraspell', BoundCuirass = 'boundcuirass', BoundHelm = 'boundhelm', BoundBoots = 'boundboots', BoundShield = 'boundshield', BoundGloves = 'boundgloves', Corprus = 'corprus', Vampirism = 'vampirism', SummonCenturionSphere = 'summoncenturionsphere', SunDamage = 'sundamage' }

-- `core.magic.effects.records`: one for each of the game's effects, by its id (`records.recall`)
-- and in a list; what the preview does not read from the game files is the type's empty value.
local function effectRecords()
  local list, names = {}, {}
  for name in pairs(MAGIC_EFFECTS) do names[#names + 1] = name end
  table.sort(names)
  for i, name in ipairs(names) do
    local id = MAGIC_EFFECTS[name]
    local r = { id = id, name = (name:gsub('(%l)(%u)', '%1 %2')), school = '', icon = '', particle = '', description = '',
      castSound = '', boltSound = '', hitSound = '', areaSound = '', castStatic = '', bolt = '', hitStatic = '', areaStatic = '',
      baseCost = 0, speed = 1, harmful = false, hasDuration = true, hasMagnitude = true, isAppliedOnce = false,
      hasAttribute = id:find('attribute') ~= nil, hasSkill = id:find('skill') ~= nil,
      onSelf = true, onTouch = true, onTarget = true, allowsSpellmaking = true, allowsEnchanting = true }
    list[i] = r
    list[id] = r
  end
  return list
end

-- Wraithguard (Static 2026-11-23: "look up any record from the load order on demand, not just
-- placed ones"): a record of the load order by id, as OpenMW's Lua gives it, asked of the
-- program (`__wg_record`, viewcore luarec.rs) the first time and kept. `kinds`: the record's
-- four-letter tags, comma-separated. Nil where the load order has none (or no program answers).
local recCache = {}
local function hostRecord(kinds, id)
  if type(id) ~= 'string' or id == '' or type(__wg_record) ~= 'function' then return nil end
  local key = kinds .. '|' .. string.lower(id)
  local c = recCache[key]
  if c == nil then
    local ok, text = pcall(__wg_record, kinds, id)
    c = (ok and type(text) == 'string' and json.decode(text)) or false
    recCache[key] = c
  end
  return c or nil
end
-- Wraithguard: a file of the data folders, or data read from one (`luafiles`: `@file` its text,
-- `@list` the paths under a prefix, `@yaml`/`@toml` a file as data, `@yamltext`/`@tomltext`
-- text as data), asked of the program the same way. Kept, but for text given (`nocache`).
local fileCache = {}
local function hostAsk(kind, arg, nocache)
  if type(arg) ~= 'string' or type(__wg_record) ~= 'function' then return nil end
  local key = kind .. '|' .. arg
  local c
  if not nocache then c = fileCache[key] end
  if c == nil then
    local ok, text = pcall(__wg_record, kind, arg)
    if ok and type(text) == 'string' then c = json.decode(text) end
    if c == nil then c = false end
    if not nocache then fileCache[key] = c end
  end
  if c == false then return nil end
  return c
end
-- A value from OpenMW's storage file (`luafiles::storage_json`): its vectors and colours again.
local revive
revive = function(v)
  if type(v) ~= 'table' then return v end
  if v['$num'] then return v['$num'] == 'inf' and math.huge or v['$num'] == '-inf' and -math.huge or 0 / 0 end
  if v['$raw'] then return nil end   -- a transform or a game object: kept for writing back, not for the scripts
  if v['$table'] then local t = {} for _, p in ipairs(v['$table']) do local k = revive(p[1]) if k ~= nil then t[k] = revive(p[2]) end end return t end
  if v['$v2'] then return util.vector2(v['$v2'][1], v['$v2'][2]) end
  if v['$v3'] then return util.vector3(v['$v3'][1], v['$v3'][2], v['$v3'][3]) end
  if v['$v4'] and util.vector4 then return util.vector4(v['$v4'][1], v['$v4'][2], v['$v4'][3], v['$v4'][4]) end
  if v['$color'] then return util.color.rgba(v['$color'][1], v['$color'][2], v['$color'][3], v['$color'][4]) end
  local t = {}
  for k, x in pairs(v) do t[k] = revive(x) end
  return t
end

-- A table of records by id from the load order (`records[id]`, `record(id)`), with `fallback`
-- answering where the load order has none.
local function recordsOf(kinds, fallback)
  local list = setmetatable({}, { __index = function(_, k)
    local r = hostRecord(kinds, k)
    if r == nil and fallback then return fallback(k) end
    return r
  end })
  return list, function(id) if type(id) == 'table' then id = id.id or id.recordId end return list[id] end
end

----------------------------------------------------------------------------- types
local function typeOf(name, tags)
  local t = { name = name }
  local kinds = table.concat(tags, ',')
  local function hasTag(x) for _, y in ipairs(tags) do if y == x then return true end end return false end
  t.objectIsInstance = function(o)
    local k = keyOf(o)
    local tg = k == 'player' and 'PLAYER' or ((obj_of(k) or {}).tag or '')
    for _, x in ipairs(tags) do if x == tg then return true end end
    return false
  end
  -- A record: its id, and the model it is drawn with when the scene has one of it.
  t.record = function(o)
    if o == nil then return nil end
    local id = type(o) == 'string' and o or o.recordId
    if not id then return nil end
    local d = type(o) == 'table' and obj_of(keyOf(o)) or nil
    local made = S.created[string.lower(id)]
    if made and hasTag(made.recordType) then return made end
    local r = kinds ~= '' and kinds ~= 'PLAYER' and hostRecord(kinds, id)
    if r then return r end
    return { id = id, name = id, model = d and d.model or '', icon = '', mwscript = d and d.script or nil }
  end
  -- A draft for world.createRecord: a template's fields (a record, or a table), then the ones given.
  if #tags == 1 and tags[1] ~= 'PLAYER' then
    t.createRecordDraft = function(fields)
      if type(fields) ~= 'table' then error(name .. '.createRecordDraft: a table of fields', 2) end
      local d = { __tag = tags[1] }
      local tpl = fields.template
      if type(tpl) == 'table' then for k, v in pairs(tpl) do if k ~= 'id' and k ~= 'recordType' then d[k] = v end end end
      for k, v in pairs(fields) do if k ~= 'template' and k ~= 'id' then d[k] = v end end
      return d
    end
  end
  -- By id as OpenMW's lists answer too (`self.type.records[self.recordId].mwscript`,
  -- FriendlierFire): a placed object's id is a record; a number or an id not placed, nil.
  t.records = setmetatable({}, { __index = function(_, k)
    if type(k) ~= 'string' then return nil end
    local made = S.created[string.lower(k)]
    if made and hasTag(made.recordType) then return made end
    local r = kinds ~= '' and kinds ~= 'PLAYER' and hostRecord(kinds, k)
    if r then return r end
    local lk = string.lower(k)
    for key, d in pairs(S.objects) do if d.id and string.lower(d.id) == lk and (d.tag == nil or d.tag == '' or hasTag(d.tag)) then return { id = k, name = k, model = d.model or '', icon = '', mwscript = d.script } end end
    if lk == 'player' then return { id = 'player', name = 'player', model = '', icon = '' } end
    return nil
  end })
  -- An enum the preview does not list (`Armor.TYPE`, `Actor.EQUIPMENT_SLOT`): each value is its name.
  return setmetatable(t, { __index = function(tt, k)
    if type(k) == 'string' and k:match('^[A-Z][A-Z_]*$') then
      local e = setmetatable({}, { __index = function(_, n) return n end })
      rawset(tt, k, e)
      return e
    end
  end })
end
types.NPC = typeOf('NPC', { 'NPC_' })
types.Creature = typeOf('Creature', { 'CREA' })
types.Player = typeOf('Player', { 'PLAYER' })
types.Actor = typeOf('Actor', { 'NPC_', 'CREA', 'PLAYER' })
types.Activator = typeOf('Activator', { 'ACTI' })
types.Container = typeOf('Container', { 'CONT' })
types.Door = typeOf('Door', { 'DOOR' })
types.Light = typeOf('Light', { 'LIGH' })
types.Static = typeOf('Static', { 'STAT' })
types.Armor = typeOf('Armor', { 'ARMO' })
types.Book = typeOf('Book', { 'BOOK' })
types.Clothing = typeOf('Clothing', { 'CLOT' })
types.Ingredient = typeOf('Ingredient', { 'INGR' })
types.Miscellaneous = typeOf('Miscellaneous', { 'MISC' })
types.Potion = typeOf('Potion', { 'ALCH' })
types.Weapon = typeOf('Weapon', { 'WEAP' })
types.Apparatus = typeOf('Apparatus', { 'APPA' })
types.Lockpick = typeOf('Lockpick', { 'LOCK' })
types.Probe = typeOf('Probe', { 'PROB' })
types.Repair = typeOf('Repair', { 'REPA' })
types.Item = typeOf('Item', { 'ARMO', 'BOOK', 'CLOT', 'INGR', 'MISC', 'ALCH', 'WEAP', 'APPA', 'LOCK', 'PROB', 'REPA', 'LIGH' })
types.LevelledCreature = typeOf('LevelledCreature', {})
types.LevelledCreature.record = function() return nil end
types.ESM4Book = typeOf('ESM4Book', {})
types.ESM4Door = typeOf('ESM4Door', {})
TYPES = { NPC_ = types.NPC, CREA = types.Creature, PLAYER = types.Player, ACTI = types.Activator, CONT = types.Container, DOOR = types.Door,
  LIGH = types.Light, STAT = types.Static, ARMO = types.Armor, BOOK = types.Book, CLOT = types.Clothing, INGR = types.Ingredient,
  MISC = types.Miscellaneous, ALCH = types.Potion, WEAP = types.Weapon, APPA = types.Apparatus, LOCK = types.Lockpick, PROB = types.Probe,
  REPA = types.Repair, [''] = typeOf('Unknown', {}) }

local function actor(o) local k = keyOf(o) local a = S.actors[k] if not a then a = { hp = 100, mp = 100, fp = 100, max = { 100, 100, 100 }, items = {} } S.actors[k] = a end return a, k end
local Inv = {}
Inv.__index = Inv
inventoryOf = function(o) return setmetatable({ __owner = keyOf(o) }, Inv) end
function Inv:countOf(id) local a = S.actors[rawget(self, '__owner')] return a and a.items and a.items[string.lower(id)] or 0 end
function Inv:find(id) local n = self:countOf(id) if n > 0 then return { recordId = string.lower(id), count = n } end return nil end
function Inv:findAll(id) local f = self:find(id) return f and { f } or {} end
function Inv:getAll() local out = {} local a = S.actors[rawget(self, '__owner')] for id, n in pairs(a and a.items or {}) do out[#out + 1] = { recordId = id, count = n } end return out end
function Inv:isResolved() return true end
function Inv:resolve() end
types.Actor.inventory, types.NPC.inventory, types.Creature.inventory, types.Player.inventory = inventoryOf, inventoryOf, inventoryOf, inventoryOf
types.Container.content, types.Container.inventory = inventoryOf, inventoryOf

local function dyn(which)
  return function(o)
    return setmetatable({}, {
      __index = function(_, f)
        local a = actor(o)
        local cur = ({ a.hp, a.mp, a.fp })[which + 1] or 0
        local base = (a.max or {})[which + 1] or cur
        if f == 'current' then return cur elseif f == 'base' or f == 'modified' then return base elseif f == 'modifier' then return 0 end
      end,
      __newindex = function(_, f, v)
        local a, k = actor(o)
        if current and current.ctx ~= 'global' and current.key ~= k then error('another object\'s stats can only be changed from a global script', 2) end
        local field = ({ 'hp', 'mp', 'fp' })[which + 1]
        if f == 'current' then local was = a[field] a[field] = v emit({ k = 'dyn', key = k, which = which, cur = v, was = was })
        elseif f == 'base' then a.max = a.max or {} a.max[which + 1] = v emit({ k = 'dyn', key = k, which = which, base = v }) end
      end,
    })
  end
end
types.Actor.stats = { dynamic = { health = dyn(0), magicka = dyn(1), fatigue = dyn(2) }, attributes = {}, skills = {},
  level = function() return { current = 1, progress = 0 } end }
types.NPC.stats, types.Creature.stats, types.Player.stats = types.Actor.stats, types.Actor.stats, types.Actor.stats
-- The player's journal, as the Scripts panel keeps it (Journal / SetJournalIndex): each quest
-- by its id, its stage; a stage set here goes back to the panel.
local function quest(id)
  id = string.lower(tostring(id))
  local q = { id = id }
  q.addJournalEntry = function(self, stage) if type(self) ~= 'table' then stage = self end S.journal[id] = stage emit({ k = 'journal', id = id, v = stage }) end
  return setmetatable(q, {
    __index = function(_, k)
      local st = S.journal[id] or 0
      if k == 'stage' then return st elseif k == 'started' then return st > 0 elseif k == 'finished' then return false end
    end,
    __newindex = function(_, k, v)
      if k == 'stage' then S.journal[id] = v emit({ k = 'journal', id = id, v = v }) else rawset(q, k, v) end
    end,
  })
end
types.Player.quests = function()
  local l = {}
  for id in pairs(S.journal) do l[id] = quest(id) end
  return setmetatable(l, { __index = function(t, id) local q = quest(id) rawset(t, string.lower(tostring(id)), q) return q end })
end
local switches = {}
types.Player.CONTROL_SWITCH = { Controls = 'playercontrols', Fighting = 'playerfighting', Jumping = 'playerjumping', Looking = 'playerlooking',
  Magic = 'playermagic', ViewMode = 'playerviewswitch', VanityMode = 'vanitymode' }
types.Player.getControlSwitch = function(_, k) return switches[k] ~= false end
types.Player.setControlSwitch = function(_, k, v) switches[k] = v end
types.Player.isCharGenFinished = function() return true end
types.Player.isTeleportingEnabled = function() return true end
types.Player.setTeleportingEnabled = function() end
types.Player.sendMenuEvent = function() end
types.Actor.isDead = function(o) return actor(o).dead or false end
types.Actor.isDeathFinished = types.Actor.isDead
types.Actor.isInActorsProcessingRange = function() return true end
types.Actor.canMove = function(o) return not actor(o).dead end
types.Actor.STANCE = { Nothing = 0, Weapon = 1, Spell = 2 }
types.Actor.getStance = function(o) return actor(o).combat and 1 or 0 end
-- Lists with methods: the methods are the list's metatable's, so `pairs` over one gives its
-- entries (none in the preview), not its functions - mods loop over an actor's spells.
local function list(methods) return setmetatable({}, { __index = methods, __len = function() return 0 end }) end
types.Actor.activeEffects = function() return list({ getEffect = function() return { magnitude = 0, magnitudeBase = 0, magnitudeModifier = 0 } end, remove = function() end, modify = function() end, set = function() end }) end
types.Actor.activeSpells = function() return list({ isSpellActive = function() return false end, add = function() end, remove = function() end, canUsePower = function() return true end }) end
types.Actor.spells = function() return list({ add = function() end, remove = function() end, clear = function() end, canUsePower = function() return true end }) end
types.Actor.getEquipment = function() return {} end
-- OpenMW's own values (resources/lua_api): an enum is a table key in many mods, so a nil there
-- is "table index is nil" (equipment and loot mods index by slot).
types.Actor.EQUIPMENT_SLOT = { Helmet = 0, Cuirass = 1, Greaves = 2, LeftPauldron = 3, RightPauldron = 4, LeftGauntlet = 5, RightGauntlet = 6, Boots = 7, Shirt = 8, Pants = 9, Skirt = 10, Robe = 11, LeftRing = 12, RightRing = 13, Amulet = 14, Belt = 15, CarriedRight = 16, CarriedLeft = 17, Ammunition = 18 }
types.Armor.TYPE = { Helmet = 0, Cuirass = 1, LPauldron = 2, RPauldron = 3, Greaves = 4, Boots = 5, LGauntlet = 6, RGauntlet = 7, Shield = 8, LBracer = 9, RBracer = 10 }
types.Weapon.TYPE = { ShortBladeOneHand = 0, LongBladeOneHand = 1, LongBladeTwoHand = 2, BluntOneHand = 3, BluntTwoClose = 4, BluntTwoWide = 5, SpearTwoWide = 6, AxeOneHand = 7, AxeTwoHand = 8, MarksmanBow = 9, MarksmanCrossbow = 10, MarksmanThrown = 11, Arrow = 12, Bolt = 13 }
types.Clothing.TYPE = { Pants = 0, Shoes = 1, Shirt = 2, Belt = 3, Robe = 4, RGlove = 5, LGlove = 6, Skirt = 7, Ring = 8, Amulet = 9 }
types.Creature.TYPE = { Creatures = 0, Daedra = 1, Undead = 2, Humanoid = 3 }
types.Apparatus.TYPE = { MortarPestle = 0, Alembic = 1, Calcinator = 2, Retort = 3 }
--[[ What OpenMW 0.52's API has that the preview answered nothing for (Static's load order,
   2026-11-19: a hundred mods stopping at a nil field). Answered as a standing actor in the
   preview would be: not swimming, on the ground, nothing equipped or selected, middling stats.
   And the names older mods still call (`stance`, `equipment`, `activeSpells` as a field). ]]
local function stat(base) return function() return { base = base, modified = base, modifier = 0, damage = 0, progress = 0 } end end
local SKILLS = { 'acrobatics', 'alchemy', 'alteration', 'armorer', 'athletics', 'axe', 'block', 'bluntweapon', 'conjuration', 'destruction',
  'enchant', 'handtohand', 'heavyarmor', 'illusion', 'lightarmor', 'longblade', 'marksman', 'mediumarmor', 'mercantile', 'mysticism',
  'restoration', 'security', 'shortblade', 'sneak', 'spear', 'speechcraft', 'unarmored' }
for _, n in ipairs(SKILLS) do types.Actor.stats.skills[n] = stat(30) end
for _, n in ipairs({ 'strength', 'intelligence', 'willpower', 'agility', 'speed', 'endurance', 'personality', 'luck' }) do types.Actor.stats.attributes[n] = stat(50) end
-- AI ratings: the record's, as the page sends them (`rates`: hello, fight, flee, alarm).
local function rate(i) return function(o) local r = (actor(o).rates or {})[i] or 0 return { base = r, modified = r, modifier = 0 } end end
types.Actor.stats.ai = { hello = rate(1), fight = rate(2), flee = rate(3), alarm = rate(4) }
types.Actor.stance = types.Actor.getStance
types.Actor.setStance = function() end
types.Actor.equipment = types.Actor.getEquipment
types.Actor.setEquipment = function() end
types.Actor.hasEquipped = function() return false end
types.Actor.isSwimming = function() return false end
types.Actor.isOnGround = function() return true end
types.Actor.getWalkSpeed = function(o) return (actor(o).walk or 150) end
types.Actor.getRunSpeed = function(o) return (actor(o).run or 300) end
types.Actor.getCurrentSpeed = function() return 0 end
types.Actor.getEncumbrance = function() return 0 end
types.Actor.getCapacity = function() return 250 end
types.Actor.getSelectedSpell = function() return nil end
types.Actor.setSelectedSpell = function() end
types.Actor.getSelectedEnchantedItem = function() return nil end
types.Actor.setSelectedEnchantedItem = function() end
types.Actor.clearSelectedCastable = function() end
types.Actor.getBarterGold = function() return 0 end
types.Actor.setBarterGold = function() end
types.Actor.getHitRecovery = function() return false end
types.Actor.setHitRecovery = function() end
types.Actor.getKnockedDown = function() return false end
types.Actor.setKnockedDown = function() end
types.Actor.getPathfindingAgentBounds = function() return { shapeType = 0, halfExtents = v3(29.27, 28.48, 66.5) } end
-- The type tables share the Actor's functions (NPC, Creature, Player), as OpenMW's inherit them.
for _, t in ipairs({ types.NPC, types.Creature, types.Player }) do
  for k, v in pairs(types.Actor) do if rawget(t, k) == nil and k ~= 'name' and k ~= 'objectIsInstance' and k ~= 'record' and k ~= 'records' then rawset(t, k, v) end end
end
-- Records looked up by id answer something with the id (the preview reads no race or class).
local function anyRecords() return setmetatable({}, { __index = function(_, id) if type(id) == 'string' then return { id = id, name = id, isPlayable = true, isBeast = false, skills = {}, spells = {}, attributes = {} } end end }) end
do
  -- The load order's races and classes (`luarec`); a stand-in where it has none.
  local races, race = recordsOf('RACE', function(id) return anyRecords()[id] end)
  local classes, class = recordsOf('CLAS', function(id) return anyRecords()[id] end)
  types.NPC.races = { records = races, record = race }
  types.NPC.classes = { records = classes, record = class }
  local signs, sign = recordsOf('BSGN')
  types.Player.birthSigns = { records = signs, record = sign }
end
--[[ The type tables' calls the preview answered only by type (TODO's Lua API, 2026-12-19): what
   each object of the scene keeps (a lock, its key and trap, a door's state, a soul, a charge,
   an NPC's factions and disposition) and what its record says (a container's capacity, a
   door's destination, an item's condition). A change a global script makes that MWScript also
   reads (a lock) goes to the page too. ]]
do
  local function stateOf(o) local d = data(o) if not d then return {} end d.lua = d.lua or {} return d.lua end
  local function recOf(o)
    local d = data(o)
    if not d or not d.id then return nil end
    return S.created[string.lower(d.id)] or hostRecord('', d.id)
  end
  local function weightOf(id) local r = S.created[string.lower(id)] or hostRecord('', id) return r and tonumber(r.weight) or 0 end
  types.BodyPart = typeOf('BodyPart', { 'BODY' })
  TYPES.BODY = types.BodyPart
  types.LevelledCreature = typeOf('LevelledCreature', { 'LEVC' })
  types.LevelledCreature.record = function() return nil end
  -- Locks (types.Lockable, and Door and Container, which OpenMW's Lockable is the base of).
  local Lockable = typeOf('Lockable', { 'DOOR', 'CONT' })
  Lockable.getLockLevel = function(o) local d = data(o) return d and tonumber(d.lock) or 0 end
  Lockable.isLocked = function(o) return Lockable.getLockLevel(o) > 0 end
  local function setLock(o, lv)
    needGlobal('lock')
    local d = data(o)
    if not d then return end
    d.lock = lv
    emit({ k = 'lock', key = keyOf(o), level = lv })
  end
  -- `lock(o)` with no level locks it again at the level it had (100 where it had none), as Lock.
  Lockable.lock = function(o, lv) local d = data(o) or {} setLock(o, tonumber(lv) or (d.lockWas and d.lockWas > 0 and d.lockWas) or 100) end
  Lockable.unlock = function(o) local d = data(o) if d and (tonumber(d.lock) or 0) > 0 then d.lockWas = d.lock end setLock(o, 0) end
  Lockable.getKeyRecord = function(o) local id = stateOf(o).key if not id then return nil end return types.Miscellaneous.records[id] or { id = id, name = id } end
  Lockable.setKeyRecord = function(o, r) needGlobal('setKeyRecord') stateOf(o).key = type(r) == 'table' and r.id or (r ~= nil and string.lower(tostring(r)) or nil) end
  local spells = recordsOf('SPEL')
  Lockable.getTrapSpell = function(o) local id = stateOf(o).trap if not id then return nil end return spells[id] or { id = id, name = id } end
  Lockable.setTrapSpell = function(o, r) needGlobal('setTrapSpell') stateOf(o).trap = type(r) == 'table' and r.id or (r ~= nil and string.lower(tostring(r)) or nil) end
  types.Lockable = Lockable
  for _, t in ipairs({ types.Door, types.Container }) do
    for _, k in ipairs({ 'getLockLevel', 'isLocked', 'lock', 'unlock', 'getKeyRecord', 'setKeyRecord', 'getTrapSpell', 'setTrapSpell' }) do rawset(t, k, Lockable[k]) end
  end
  -- Doors: where a teleport door leads (the reference's DODT, as the scene has it), and the
  -- state a script opened or closed it to (OpenMW's DOOR_STATE: Idle, Opening, Closing).
  types.Door.STATE = { Idle = 0, Opening = 1, Closing = 2 }
  types.Door.isTeleport = function(o) local d = data(o) return d ~= nil and d.door ~= nil end
  types.Door.destPosition = function(o) local d = data(o) local p = d and d.door and d.door.pos return p and v3(p[1], p[2], p[3]) or nil end
  types.Door.destRotation = function(o)
    local d = data(o) local r = d and d.door and d.door.rot
    if not r then return nil end
    return util.transform.rotateZ(r[3] or 0) * util.transform.rotateY(r[2] or 0) * util.transform.rotateX(r[1] or 0)
  end
  types.Door.destCell = function(o)
    local d = data(o) local door = d and d.door
    if not door then return nil end
    local name = door.cell or ''
    if name == '' then local p = door.pos or { 0, 0, 0 } return cellOf({ name = '', ext = true, gx = floor(p[1] / 8192), gy = floor(p[2] / 8192) }) end
    return cellOf({ name = name, ext = false })
  end
  types.Door.getDoorState = function(o) return stateOf(o).doorState or 0 end
  types.Door.isOpen = function(o) return stateOf(o).open == true end
  types.Door.isClosed = function(o) return stateOf(o).open ~= true end
  -- Opened or closed (`openState`), or the other way when none is given; the turn is the page's.
  types.Door.activateDoor = function(o, open)
    needGlobal('activateDoor')
    local st = stateOf(o)
    if open == nil then open = st.open ~= true end
    st.open = open and true or false
    st.doorState = 0
    emit({ k = 'door', key = keyOf(o), open = st.open })
  end
  -- Containers: what the record holds (its capacity) and what is in it now.
  types.Container.getCapacity = function(o) local r = recOf(o) return r and tonumber(r.weight) or 0 end
  types.Container.getEncumbrance = function(o)
    local a = S.actors[keyOf(o)]
    local w = 0
    for id, n in pairs(a and a.items or {}) do w = w + weightOf(id) * n end
    return w
  end
  -- Items: their data (condition, charge, soul), kept per object over the record's.
  types.Item.itemData = function(o)
    local st, r = stateOf(o), recOf(o) or {}
    return setmetatable({}, {
      __index = function(_, k)
        if k == 'condition' then return st.condition or tonumber(r.health) or nil end
        if k == 'enchantmentCharge' then return st.charge end
        if k == 'soul' then return st.soul end
      end,
      __newindex = function(_, k, v)
        needGlobal('itemData')
        if k == 'condition' then st.condition = v elseif k == 'enchantmentCharge' then st.charge = v elseif k == 'soul' then st.soul = v
        else error('cannot set ' .. tostring(k) .. ' on ItemData', 2) end
      end,
    })
  end
  types.Item.getEnchantmentCharge = function(o) return stateOf(o).charge end
  types.Item.setEnchantmentCharge = function(o, v) needGlobal('setEnchantmentCharge') stateOf(o).charge = tonumber(v) end
  types.Item.isCarriable = function(o) local d = data(o) if d and d.tag == 'LIGH' then local r = recOf(o) return not r or r.isCarriable ~= false end return true end
  types.Item.isRestocking = function(o) local d = data(o) return d ~= nil and (tonumber(d.count) or 1) < 0 end
  types.Miscellaneous.getSoul = function(o) return stateOf(o).soul end
  types.Miscellaneous.setSoul = function(o, id) needGlobal('setSoul') stateOf(o).soul = id ~= nil and string.lower(tostring(id)) or nil end
  for _, t in ipairs({ types.Armor, types.Book, types.Clothing, types.Ingredient, types.Miscellaneous, types.Potion, types.Weapon, types.Apparatus, types.Lockpick, types.Probe, types.Repair, types.Light }) do
    for _, k in ipairs({ 'itemData', 'getEnchantmentCharge', 'setEnchantmentCharge', 'isCarriable', 'isRestocking' }) do if rawget(t, k) == nil then rawset(t, k, types.Item[k]) end end
  end
  -- NPCs: their factions (the record's primary faction and rank to begin with), reputation,
  -- expulsion, base disposition (the record's) and werewolf state, kept per actor.
  local function npc(o)
    local a = actor(o)
    if not a.factions then
      a.factions = {}
      local r = recOf(o)
      if r and r.primaryFaction then a.factions[string.lower(r.primaryFaction)] = { rank = tonumber(r.primaryFactionRank) or 1, rep = 0 } end
      a.disp = r and tonumber(r.baseDisposition) or 50
    end
    return a
  end
  local function fid(f) return string.lower(type(f) == 'table' and f.id or tostring(f or '')) end
  local function clampDisp(v) return math.max(0, math.min(100, v)) end
  types.NPC.getFactions = function(o) local l = {} for id in pairs(npc(o).factions) do l[#l + 1] = id end table.sort(l) return l end
  types.NPC.getFactionRank = function(o, f) local m = npc(o).factions[fid(f)] return m and m.rank or 0 end
  types.NPC.setFactionRank = function(o, f, r)
    local m = npc(o).factions[fid(f)]
    if not m then error('the actor is not a member of ' .. fid(f), 2) end
    m.rank = math.max(1, floor(tonumber(r) or 1))
  end
  types.NPC.modifyFactionRank = function(o, f, d) local m = npc(o).factions[fid(f)] if m then m.rank = math.max(1, m.rank + floor(tonumber(d) or 0)) end end
  types.NPC.joinFaction = function(o, f) local a = npc(o) local id = fid(f) if not a.factions[id] then a.factions[id] = { rank = 1, rep = 0 } end end
  types.NPC.leaveFaction = function(o, f) npc(o).factions[fid(f)] = nil end
  types.NPC.getFactionReputation = function(o, f) local m = npc(o).factions[fid(f)] return m and m.rep or 0 end
  types.NPC.setFactionReputation = function(o, f, v) local a = npc(o) local id = fid(f) a.factions[id] = a.factions[id] or { rank = 0, rep = 0 } a.factions[id].rep = floor(tonumber(v) or 0) end
  types.NPC.modifyFactionReputation = function(o, f, d) types.NPC.setFactionReputation(o, f, types.NPC.getFactionReputation(o, f) + (tonumber(d) or 0)) end
  types.NPC.expel = function(o, f) local m = npc(o).factions[fid(f)] if m then m.expelled = true end end
  types.NPC.clearExpelled = function(o, f) local m = npc(o).factions[fid(f)] if m then m.expelled = nil end end
  types.NPC.isExpelled = function(o, f) local m = npc(o).factions[fid(f)] return m ~= nil and m.expelled == true end
  types.NPC.getBaseDisposition = function(o) return npc(o).disp end
  types.NPC.setBaseDisposition = function(o, _, v) npc(o).disp = clampDisp(floor(tonumber(v) or 0)) end
  types.NPC.modifyBaseDisposition = function(o, _, d) local a = npc(o) a.disp = clampDisp(a.disp + floor(tonumber(d) or 0)) end
  -- The record's base and what scripts changed; the player's race, Personality and faction terms are not added (no player record).
  types.NPC.getDisposition = function(o) return clampDisp(npc(o).disp) end
  types.NPC.isWerewolf = function(o) return actor(o).werewolf == true end
  types.NPC.setWerewolf = function(o, on) needGlobal('setWerewolf') actor(o).werewolf = on and true or false end
  -- The player: their crime level, birthsign, the topics they know and the journal's entries.
  local crime, sign, topics = 0, nil, {}
  types.Player.getCrimeLevel = function() return crime end
  types.Player.setCrimeLevel = function(_, v) needGlobal('setCrimeLevel') crime = math.max(0, floor(tonumber(v) or 0)) end
  types.Player.getBirthSign = function() return sign or '' end
  types.Player.setBirthSign = function(_, r) needGlobal('setBirthSign') sign = type(r) == 'table' and r.id or (r ~= nil and string.lower(tostring(r)) or nil) end
  types.Player.addTopic = function(_, id) needGlobal('addTopic') topics[string.lower(tostring(id))] = true end
  -- The journal as the Scripts panel keeps it: one entry a quest at its stage (the stage's text
  -- is the INFO's, which the preview does not read), and the topics added.
  types.Player.journal = function()
    local e = {}
    for id, stage in pairs(S.journal) do e[#e + 1] = { questId = id, stage = stage, text = '', day = S.day, month = S.month, dayOfMonth = S.day } end
    table.sort(e, function(x, y) return x.questId < y.questId end)
    local t = {}
    for id in pairs(topics) do t[id] = { id = id, name = id, entries = {} } end
    return { journalTextEntries = e, topics = t }
  end
  for _, k in ipairs({ 'getFactions', 'getFactionRank', 'setFactionRank', 'modifyFactionRank', 'joinFaction', 'leaveFaction', 'getFactionReputation',
    'setFactionReputation', 'modifyFactionReputation', 'expel', 'clearExpelled', 'isExpelled', 'getBaseDisposition', 'setBaseDisposition',
    'modifyBaseDisposition', 'getDisposition', 'isWerewolf', 'setWerewolf', 'races', 'classes', 'createRecordDraft' }) do
    if rawget(types.Player, k) == nil then rawset(types.Player, k, types.NPC[k]) end
  end
end

-------------------------------------------------------------------------- scripts
local scripts = {}       -- the running instances, in start order
local byKey = {}         -- object key -> instances
local registered = {}    -- {path, flags} in load order (built-ins first)
local sources = {}       -- lowercased path -> text
local globalQueue, localQueue = {}, {}
local ifaceGlobal, ifaceLocal = {}, {}
local timers, named = {}, {}

-- Wraithguard: each script's time since the last answer (ms), its outermost calls (a call into
-- another script's interface is the caller's) - the Scripts panel's cost column (Static 2026-11-23).
local costs = {}
local function call(inst, fn, ...)
  if type(fn) ~= 'function' then return true end
  local was = current
  local t0 = was == nil and clock() or nil
  current = inst
  -- This call's budget (a call inside a call keeps the outer one's when it ends).
  local d0, m0 = deadline, memory_top
  deadline, memory_top, timedOut = clock() + LIMITS.seconds, gcount('count') + LIMITS.memory_kb, false
  local res = { pcall(fn, ...) }
  local stopped = timedOut
  deadline, memory_top, timedOut = d0, m0, false
  current = was
  if t0 then local p = inst.path or '?' costs[p] = (costs[p] or 0) + (clock() - t0) * 1000 end
  if stopped then
    inst.dead = true
    res = { false, TIMEOUT }
  end
  if not res[1] then
    -- Once each: a handler that fails every frame is named once, not thirty times a second.
    local msg = tostring(res[2])
    local key = 'err|' .. inst.path .. '|' .. msg
    if not said[key] then said[key] = true log('error', inst.path, msg) end
    inst.errors = (inst.errors or 0) + 1
  end
  return unpack(res)
end
local function deliver(list, name, d)
  for i = #list, 1, -1 do
    local inst = list[i]
    local h = not inst.dead and inst.events[name]
    if h then
      local _, ret = call(inst, h, d)
      if ret == false then return end
    end
  end
end
sendLocal = function(key, name, d) localQueue[#localQueue + 1] = { key, name, d } end

---------------------------------------------------------------------------- packages
------------------------------------------------------- every documented call (Static 2026-11-23)
-- OpenMW's API as its own definition files describe it (`lua_api/openmw.json`, written by
-- tools/lua_api_surface.py): a call this prelude does not do yet is still there, answers a
-- value of the type the documentation gives (0, false, '', an empty list, or an object of the
-- documented type whose own calls are there too), and says once that it is not run in the
-- preview. A script that reaches for any documented name gets something, never nil to call.
-- Implemented tables keep what they have: only names they lack are filled, and on the scene's
-- own objects only calls are (a field that is nil there is nil in the game too: `cell` in an
-- inventory, `parentContainer` in a cell).
local API
local MWSE_API      -- MWSE's, the same way (`lua_api/mwse.json`, `mwse_env`)
local api_n = 0
local api_filled = setmetatable({}, { __mode = 'k' })
local api_stubbed = {}     -- `Type.name` the preview only answers by type (`__wg_api_stubbed`)
function __wg_api_stubbed() local t = json.array() for k in pairs(api_stubbed) do t[#t + 1] = k end table.sort(t) return json.encode(t) end
local api_fill
local function api_value(t, path, A)
  A = A or API
  if t == 'number' or t == 'float' or t == 'int' or t == 'integer' then return 0 end
  if t == 'boolean' then return false end
  if t == 'string' then return '' end
  if t == 'table' then return {} end
  -- An iterator (`for o in tes3.iterateObjects(...)`, `cell:iterateReferences()`): one that
  -- gives nothing, rather than nil to call (the Nexus dump, 2026-11-23: 130 mods stopped there).
  if t == 'function' then return function() return nil end end
  if A and A.types[t] then return api_fill({}, t, path, true, nil, A) end
  return nil
end
local function api_look(tname, k, path, fields, ctx, A)
  -- A metamethod the definitions list (`interfaces.__index`) is how the table answers, not a call.
  if type(k) == 'string' and k:sub(1, 2) == '__' then return nil end
  local ty, guard = tname, 0
  while ty and guard < 16 do
    guard = guard + 1
    local D = A.types[ty]
    if not D then return nil end
    local r = D.fns[k]
    -- Only for some kinds of script, as its documentation says (`storage.playerSection`): nil elsewhere.
    local only = A.only and A.only[ty .. '.' .. k]
    if r ~= nil and only and ctx then
      local ok = false
      for _, c in ipairs(only) do if c == ctx then ok = true end end
      if not ok then return nil end
    end
    if r ~= nil then
      local full = path .. '.' .. k
      api_stubbed[ty .. '.' .. k] = true
      return function() once('api:' .. full, 'skip', full .. ' is not run in the preview') return api_value(r, full .. '()', A) end
    end
    local f = D.fields[k]
    if f ~= nil then
      if not fields then return nil end
      -- A plain value first: MWSE documents `string` and `table` as libraries too, and
      -- `tes3.installDirectory` (a string) came back as a table of string's calls.
      if f == 'string' or f == 'number' or f == 'boolean' or f == 'integer' then
        if f == 'string' then return k end
        if f == 'boolean' then return false end
        api_n = api_n + 1 return api_n
      end
      if f == 'table' then return {} end
      if A.types[f] then return api_fill({}, f, path .. '.' .. k, true, ctx, A) end
      -- A constant (an enumeration's member): a number of its own, or its own name.
      if f == 'number' then api_n = api_n + 1 return api_n end
      if f == 'string' then return k end
      if f == 'boolean' then return false end
      return nil
    end
    ty = D.extends
  end
  return nil
end
-- `tbl` given the names `tname` documents that it lacks. `fields`: its documented fields too
-- (a package's, or a stand-in's), not only its calls.
api_fill = function(tbl, tname, path, fields, ctx, A)
  A = A or API
  if not A or type(tbl) ~= 'table' or not A.types[tname] then return tbl end
  local mt = getmetatable(tbl)
  local key = mt or tbl
  if api_filled[key] then return tbl end
  api_filled[key] = true
  local look = function(k) if type(k) ~= 'string' then return nil end return api_look(tname, k, path, fields, ctx, A) end
  if mt == nil then
    setmetatable(tbl, { __index = function(t, k) local v = look(k) if v ~= nil then rawset(t, k, v) end return v end })
  else
    local old = rawget(mt, '__index')
    rawset(mt, '__index', function(t, k)
      local v
      if type(old) == 'function' then v = old(t, k) elseif type(old) == 'table' then v = old[k] end
      if v ~= nil then return v end
      return look(k)
    end)
  end
  -- What it already has of the documented sub-tables (`types.Actor`, `core.magic`): filled too.
  local D = A.types[tname]
  for k, f in pairs(D.fields) do
    local sub = rawget(tbl, k)
    if type(sub) == 'table' and A.types[f] then api_fill(sub, f, path .. '.' .. k, true, ctx, A) end
  end
  return tbl
end
-- MWSE's surface is kept as text until a load order has an MWSE mod (`mwse_start` reads it then).
local mwse_api_text
function __wg_mwse_api(arg) mwse_api_text = arg return 'ok' end
function __wg_api(arg)
  API = json.decode(arg)
  -- The scene's objects: the calls GameObject documents (fields stay the scene's own).
  api_fill(setmetatable({}, Obj), 'GameObject', 'GameObject', false)
  return 'ok'
end
local function api_package(name, v, inst)
  local t = API and API.packages[name]
  if not t then return v end
  if v == nil then v = {} end
  return api_fill(v, t, name, true, inst and inst.ctx)
end

local packages = {}
local storage = {}
local function section(name)
  local s = storage[name]
  if s then return s end
  local d, subs = {}, {}
  s = {
    get = function(_, k) return d[k] end,
    getCopy = function(_, k) return d[k] end,
    set = function(_, k, v) d[k] = v for _, f in ipairs(subs) do pcall(f, name, k) end end,
    asTable = function() local t = {} for k, v in pairs(d) do t[k] = v end return t end,
    reset = function(_, t) d = t or {} end,
    subscribe = function(_, cb) subs[#subs + 1] = type(cb) == 'table' and cb.fn or cb end,
    setLifeTime = function() end,
  }
  storage[name] = s
  return s
end
local weatherRecs = {}
local made = 0         -- objects world.createObject made (their keys)
local function weatherRecord(i)
  local name = S.weathers[i + 1] or 'Clear'
  local r = weatherRecs[name]
  if not r then r = { recordId = string.lower(name), name = name, scriptId = i } weatherRecs[name] = r end
  return r
end

packages['openmw.util'] = function() return util end
-- core.stats: Morrowind's attributes and skills as OpenMW lists them (by index, and by id:
-- `core.stats.Skill.records.unarmored`, skill-evolution; `...Attribute.records.personality`, MRF),
-- each skill with its governing attribute and specialization.
local STATS
do
  local function list(rows)
    local l = {}
    for i, r in ipairs(rows) do l[i] = r end
    return setmetatable(l, { __index = function(_, k) if type(k) == 'string' then local lk = string.lower(k) for _, r in ipairs(rows) do if r.id == lk then return r end end end return nil end })
  end
  local attrs = {}
  for _, a in ipairs({ { 'strength', 'Strength' }, { 'intelligence', 'Intelligence' }, { 'willpower', 'Willpower' }, { 'agility', 'Agility' },
    { 'speed', 'Speed' }, { 'endurance', 'Endurance' }, { 'personality', 'Personality' }, { 'luck', 'Luck' } }) do
    attrs[#attrs + 1] = { id = a[1], name = a[2], description = '', icon = 'icons/k/attribute_' .. a[1] .. '.dds' }
  end
  local skills = {}
  -- id, name, governing attribute, specialization: in Morrowind's order (SKIL's index).
  for _, k in ipairs({ { 'block', 'Block', 'agility', 'combat' }, { 'armorer', 'Armorer', 'endurance', 'combat' },
    { 'mediumarmor', 'Medium Armor', 'endurance', 'combat' }, { 'heavyarmor', 'Heavy Armor', 'endurance', 'combat' },
    { 'bluntweapon', 'Blunt Weapon', 'strength', 'combat' }, { 'longblade', 'Long Blade', 'strength', 'combat' },
    { 'axe', 'Axe', 'strength', 'combat' }, { 'spear', 'Spear', 'endurance', 'combat' }, { 'athletics', 'Athletics', 'speed', 'combat' },
    { 'enchant', 'Enchant', 'intelligence', 'magic' }, { 'destruction', 'Destruction', 'willpower', 'magic' },
    { 'alteration', 'Alteration', 'willpower', 'magic' }, { 'illusion', 'Illusion', 'personality', 'magic' },
    { 'conjuration', 'Conjuration', 'intelligence', 'magic' }, { 'mysticism', 'Mysticism', 'willpower', 'magic' },
    { 'restoration', 'Restoration', 'willpower', 'magic' }, { 'alchemy', 'Alchemy', 'intelligence', 'magic' },
    { 'unarmored', 'Unarmored', 'speed', 'magic' }, { 'security', 'Security', 'intelligence', 'stealth' },
    { 'sneak', 'Sneak', 'agility', 'stealth' }, { 'acrobatics', 'Acrobatics', 'strength', 'stealth' },
    { 'lightarmor', 'Light Armor', 'agility', 'stealth' }, { 'shortblade', 'Short Blade', 'speed', 'stealth' },
    { 'marksman', 'Marksman', 'agility', 'stealth' }, { 'mercantile', 'Mercantile', 'personality', 'stealth' },
    { 'speechcraft', 'Speechcraft', 'personality', 'stealth' }, { 'handtohand', 'Hand-to-hand', 'speed', 'stealth' } }) do
    skills[#skills + 1] = { id = k[1], name = k[2], attribute = k[3], specialization = k[4], description = '',
      icon = 'icons/k/' .. k[1] .. '.dds', skillGain = { 1, 1, 1, 1 }, school = nil }
  end
  local A, Sk = list(attrs), list(skills)
  STATS = { Attribute = { records = A, record = function(id) return A[id] end },
            Skill = { records = Sk, record = function(id) return Sk[id] end } }
end
packages['openmw.core'] = function(inst)
  local core = {
    -- The install's (luarun.rs `api_revision`); scripts refuse an OpenMW older than they need.
    API_REVISION = S.apiRevision or 166,
    getSimulationTime = function() return S.sim end,
    getSimulationTimeScale = function() return S.simScale end,
    getGameTime = function() return ((S.day - 1) + (S.month - 1) * 30) * 86400 + S.hour * 3600 end,
    getGameTimeScale = function() return S.gameScale end,
    getRealTime = function() return S.real end,
    getRealFrameDuration = function() return S.rdt end,
    getSimulationFrameDuration = function() return S.dt end,
    isWorldPaused = function() return next(S.paused) ~= nil end,
    -- The install's `[Game] difficulty` (settings.cfg, luarun.rs `game_settings`), -100 to 100.
    getGameDifficulty = function() return S.difficulty end,
    -- OpenMW quits to the OS; the preview stops its Lua run (every script) and says so.
    quit = function()
      for _, i in ipairs(scripts) do i.dead = true end
      emit({ k = 'quit', by = current and current.path or '' })
    end,
    sendGlobalEvent = function(name, d) globalQueue[#globalQueue + 1] = { name, d } end,
    -- The game settings the built-ins read (the UI's colors, the vanity delay), as Morrowind ships them.
    getGMST = function(k)
      local t = { FontColor_color_header = '223,201,159', FontColor_color_normal = '202,165,96', FontColor_color_normal_over = '223,201,159',
        FontColor_color_normal_pressed = '243,237,221', FontColor_color_active = '96,112,202', FontColor_color_active_over = '223,201,159',
        FontColor_color_active_pressed = '243,237,221', FontColor_color_disabled = '179,168,135', FontColor_color_disabled_over = '223,201,159',
        FontColor_color_disabled_pressed = '243,237,221', FontColor_color_link = '112,126,207', FontColor_color_link_over = '143,155,218',
        FontColor_color_link_pressed = '175,184,228', FontColor_color_journal_link = '37,49,112', FontColor_color_journal_link_over = '58,77,175',
        FontColor_color_journal_link_pressed = '112,126,207', FontColor_color_journal_topic = '0,0,0', FontColor_color_journal_topic_over = '58,77,175',
        FontColor_color_journal_topic_pressed = '112,126,207', FontColor_color_answer = '150,50,30', FontColor_color_answer_over = '223,201,159',
        FontColor_color_answer_pressed = '243,237,221', FontColor_color_notify = '223,201,159', FontColor_color_big_normal = '202,165,96',
        FontColor_color_big_header = '223,201,159', FontColor_color_count = '223,201,159', FontColor_color_positive = '223,201,159',
        FontColor_color_negative = '200,60,30', FontColor_color_health = '200,60,30', FontColor_color_magic = '53,69,159',
        FontColor_color_fatigue = '0,150,60', FontColor_color_misc = '0,205,205', FontColor_color_weapon_fill = '200,60,30',
        FontColor_color_magic_fill = '200,60,30', FontColor_color_background = '0,0,0', FontColor_color_focus = '80,80,80',
        -- OpenMW's camera.lua: the seconds idle before the vanity view.
        fVanityDelay = 30 }
      if type(k) ~= 'string' then return nil end
      local lk = string.lower(k)
      -- The load order's own settings first (numbers and text), by name in any case: a GMST's
      -- name is not case-sensitive (InventoryExtender asks 'fontcolor_color_normal').
      local n = S.gmst[lk]
      if n ~= nil then return n end
      n = S.gmstText[lk]
      if n ~= nil then return n end
      for name, v in pairs(t) do if string.lower(name) == lk then return v end end
      -- A font colour not listed: the normal one, rather than nil.
      if lk:match('^fontcolor_') then return '202,165,96' end
      return nil
    end,
    -- The load order's content files (`content=`), as OpenMW answers: `has` and `indexOf`
    -- ignore case, `indexOf` is 1-based and nil for one not loaded.
    contentFiles = {
      has = function(name) return S.contentIndex[string.lower(tostring(name))] ~= nil end,
      indexOf = function(name) return S.contentIndex[string.lower(tostring(name))] end,
      list = S.content,
    },
    l10n = function() return function(k) return k end end,
    getFormId = function(file, id) return tostring(id) end,
    sound = {
      isEnabled = function() return true end,
      playSound3d = function(id, o, opt) local k = keyOf(o) S.sounds[k .. '|' .. string.lower(id)] = true emit({ k = 'sound3d', id = id, key = k, vol = opt and opt.volume, loop = opt and opt.loop }) end,
      playSoundFile3d = function(file, o, opt) emit({ k = 'say', file = file, key = keyOf(o) }) end,
      stopSound3d = function(id, o) local k = keyOf(o) S.sounds[k .. '|' .. string.lower(id)] = nil emit({ k = 'stop3d', id = id, key = k }) end,
      stopSoundFile3d = function() end,
      isSoundPlaying = function(id, o) return S.sounds[keyOf(o) .. '|' .. string.lower(id)] == true end,
      isSoundFilePlaying = function(file, o) return S.sounds[keyOf(o) .. '|*say'] == true end,
      say = function(file, o, text) local k = keyOf(o) S.sounds[k .. '|*say'] = true emit({ k = 'say', file = file, key = k, text = text }) end,
      stopSay = function() end,
      isSayActive = function(o) return S.sounds[keyOf(o) .. '|*say'] == true end,
    },
    weather = {
      getCurrent = function() return weatherRecord(S.weather) end,
      getNext = function() return nil end,
      getTransition = function() return 0 end,
      changeWeather = function(region, rec)
        if inst.ctx ~= 'global' then error('core.weather.changeWeather can only be used in global scripts', 2) end
        local name = type(rec) == 'table' and (rec.name or rec.recordId) or tostring(rec)
        for i, n in ipairs(S.weathers) do if string.lower(n) == string.lower(name) then S.weather = i - 1 end end
        emit({ k = 'weather', name = name })
      end,
      records = {},
    },
    -- core.magic's enums as OpenMW gives them (resources/lua_api/openmw/core.lua).
    magic = { EFFECT_TYPE = MAGIC_EFFECTS, RANGE = { Self = 0, Touch = 1, Target = 2 },
      SPELL_TYPE = { Spell = 0, Ability = 1, Blight = 2, Disease = 3, Curse = 4, Power = 5 },
      ENCHANTMENT_TYPE = { CastOnce = 0, CastOnStrike = 1, CastOnUse = 2, ConstantEffect = 3 },
      effects = { records = effectRecords() }, spells = { records = (recordsOf('SPEL')) }, enchantments = { records = (recordsOf('ENCH')) } },
    stats = STATS,
    dialogue = { journal = { records = {} }, topic = { records = {} }, greeting = { records = {} }, persuasion = { records = {} }, voice = { records = {} } },
    mwscripts = { records = (recordsOf('SCPT')) },
    factions = { records = (recordsOf('FACT')) }, regions = { records = {} },
  }
  for i = 1, #S.weathers do core.weather.records[i] = weatherRecord(i - 1) end
  return core
end
packages['openmw.async'] = function(inst)
  -- A game timer is kept in simulation seconds at today's game time scale (world.advanceTime
  -- brings the ones waiting nearer); a real-time one runs on the real clock, paused or not.
  local function at(delay, game) return S.sim + (game and delay / S.gameScale or delay) end
  local function realAt(delay) return S.real + (tonumber(delay) or 0) end
  return {
    registerTimerCallback = function(_, name, fn) named[inst.path .. '|' .. name] = fn return { name = name, fn = fn } end,
    newSimulationTimer = function(_, delay, cb, arg) timers[#timers + 1] = { at = at(delay), cb = cb, arg = arg, inst = inst } end,
    newGameTimer = function(_, delay, cb, arg) timers[#timers + 1] = { at = at(delay, true), cb = cb, arg = arg, inst = inst, game = true } end,
    newRealTimeTimer = function(_, delay, cb, arg) timers[#timers + 1] = { at = realAt(delay), cb = cb, arg = arg, inst = inst, real = true } end,
    newUnsavableSimulationTimer = function(_, delay, fn) timers[#timers + 1] = { at = at(delay), cb = fn, inst = inst } end,
    newUnsavableGameTimer = function(_, delay, fn) timers[#timers + 1] = { at = at(delay, true), cb = fn, inst = inst, game = true } end,
    newUnsavableRealTimeTimer = function(_, delay, fn) timers[#timers + 1] = { at = realAt(delay), cb = fn, inst = inst, real = true } end,
    callback = function(_, fn) return fn end,
  }
end
packages['openmw.storage'] = function(inst)
  -- As OpenMW gives it: the player's sections to player and menu scripts only, every
  -- player's to global ones. OpenMW's settings scripts store a group's defaults in
  -- `storage.playerSection or storage.globalSection`: a global group's defaults went to the
  -- player's sections, and the global and actor scripts reading them found nothing.
  local ctx = inst and inst.ctx
  local player = ctx == 'player' or ctx == 'menu'
  return {
    globalSection = function(n) return section('g:' .. n) end,
    playerSection = player and function(n) return section('p:' .. n) end or nil,
    allPlayers = ctx == 'global' and function() return {} end or nil,
    -- Every section by its name (OpenMW's `allGlobalSections`, `allPlayerSections`).
    allGlobalSections = function() local t = {} for k, sec in pairs(storage) do if k:sub(1, 2) == 'g:' then t[k:sub(3)] = sec end end return t end,
    allPlayerSections = player and function() local t = {} for k, sec in pairs(storage) do if k:sub(1, 2) == 'p:' then t[k:sub(3)] = sec end end return t end or nil,
    LIFE_TIME = { Persistent = 0, GameSession = 1, Temporary = 2 },
  }
end
-- What vfs.type answers for a handle vfs.open gave: 'file', then 'closed file' once closed.
local openFiles = setmetatable({}, { __mode = 'k' })
local function vfsFile(text)
  local pos, f = 1, {}
  local function line(keep) if pos > #text then return nil end
    local e = string.find(text, '\n', pos, true) or (#text + 1)
    local l = string.sub(text, pos, keep and e or e - 1) pos = e + 1
    if not keep then l = string.gsub(l, '\r$', '') end return l end
  local function one(fmt)
    if fmt == nil or fmt == '*l' or fmt == 'l' then return line(false) end
    if fmt == '*L' or fmt == 'L' then return line(true) end
    if fmt == '*a' or fmt == 'a' then local r = string.sub(text, pos) pos = #text + 1 return r end
    if fmt == '*n' or fmt == 'n' then local a, b = string.find(text, '^%s*[-+]?%d*%.?%d+[eE]?[-+]?%d*', pos) if not a then return nil end pos = b + 1 return tonumber(string.sub(text, a, b)) end
    if type(fmt) == 'number' then if pos > #text then return nil end local r = string.sub(text, pos, pos + fmt - 1) pos = pos + fmt return r end
    error('bad format ' .. tostring(fmt), 3)
  end
  function f:read(...) local n = select('#', ...) if n == 0 then return one() end local r = {} for i = 1, n do r[i] = one((select(i, ...))) end return unpack(r, 1, n) end
  function f:lines(fmt) return function() return one(fmt) end end
  function f:seek(whence, off) whence = whence or 'cur' off = off or 0
    if whence == 'set' then pos = off + 1 elseif whence == 'end' then pos = #text + off + 1 else pos = pos + off end return pos - 1 end
  function f:close() openFiles[f] = 'closed file' return true end
  f.fileName = ''
  openFiles[f] = 'file'
  return f
end
packages['openmw.vfs'] = function()
  return {
    -- The music the scene was given, then the rest of the data folders (`luafiles` `@list`).
    pathsWithPrefix = function(prefix)
      local p, i, j, seen, more = string.lower(string.gsub(tostring(prefix), '\\', '/')), 0, 0, {}, nil
      return function()
        while true do
          i = i + 1
          local f = S.files[i]
          if not f then break end
          if string.lower(f):sub(1, #p) == p then seen[string.lower(f)] = true return f end
        end
        more = more or hostAsk('@list', p) or {}
        while true do
          j = j + 1
          local f = more[j]
          if not f then return nil end
          if not seen[f] then return f end
        end
      end
    end,
    type = function(h) return openFiles[h] end,
    fileExists = function(path)
      local p = string.lower(string.gsub(tostring(path), '\\', '/'))
      for _, f in ipairs(S.files) do if string.lower(f) == p then return true end end
      return sources[p] ~= nil or hostAsk('@file', p) ~= nil
    end,
    -- The texts the runner was given (scripts and what they require, OpenMW's own): a file
    -- handle as OpenMW's (read '*a' / '*l' / '*n' / a count, lines, seek, close). MSS reads
    -- OpenMW's music script this way. Any other file: nil and why, as OpenMW for a missing one.
    -- Any other text file of the data folders, asked of the program (`luafiles`, Static 2026-11-23).
    open = function(path) local p = string.lower(string.gsub(tostring(path), '\\', '/'))
      local t = sources[p] or hostAsk('@file', p)
      if not t then return nil, 'Can not open file ' .. tostring(path) end
      return vfsFile(t) end,
    lines = function(path) local p = string.lower(string.gsub(tostring(path), '\\', '/'))
      local t = sources[p] or hostAsk('@file', p)
      if not t then error('Can not open file ' .. tostring(path), 2) end
      return vfsFile(t):lines() end,
  }
end
-- openmw.debug as the console's toggles (OpenMW's `TAI`, `TCL`, `TGM`, `TM`, `TW`, `TCB`...): one
-- state for every script. AI and MWScript are applied to the Preview's own (`debug` effect:
-- every actor's AI, the Scripts panel's MWScript); god mode, collision, the render modes and the
-- shaders are kept and answered, and said once applied (the Preview has no player body, and its
-- view draws as its own settings say).
do
local DEBUG = { ai = true, collision = true, god = false, mwscript = true, render = {}, nav = 0, hot = false, shots = 0 }
-- OpenMW's `MWRender::RenderMode` and `NavMeshMode` values.
local RENDER_MODE = { CollisionDebug = 0, Wireframe = 1, Pathgrid = 2, Water = 3, Scene = 4, NavMesh = 5, ActorsPaths = 6, RecastMesh = 7 }
local NAV_MESH_RENDER_MODE = { AreaType = 0, UpdateFrequency = 1 }
packages['openmw.debug'] = function()
  local function toggled(what, on) emit({ k = 'debug', what = what, on = on, by = current and current.path or '' }) end
  return {
    RENDER_MODE = RENDER_MODE, NAV_MESH_RENDER_MODE = NAV_MESH_RENDER_MODE,
    isAIEnabled = function() return DEBUG.ai end,
    isCollisionEnabled = function() return DEBUG.collision end,
    isGodMode = function() return DEBUG.god end,
    isMWScriptEnabled = function() return DEBUG.mwscript end,
    toggleAI = function() DEBUG.ai = not DEBUG.ai toggled('ai', DEBUG.ai) end,
    toggleCollision = function() DEBUG.collision = not DEBUG.collision toggled('collision', DEBUG.collision) end,
    toggleGodMode = function() DEBUG.god = not DEBUG.god toggled('god', DEBUG.god) end,
    toggleMWScript = function() DEBUG.mwscript = not DEBUG.mwscript toggled('mwscript', DEBUG.mwscript) end,
    toggleRenderMode = function(m)
      local name
      for n, v in pairs(RENDER_MODE) do if v == m then name = n end end
      if not name then error('Debug.toggleRenderMode: not a RENDER_MODE value: ' .. tostring(m), 2) end
      DEBUG.render[name] = not DEBUG.render[name]
      toggled('render:' .. name, DEBUG.render[name])
    end,
    setNavMeshRenderMode = function(m)
      local ok = false
      for _, v in pairs(NAV_MESH_RENDER_MODE) do if v == m then ok = true end end
      if not ok then error('Debug.setNavMeshRenderMode: not a NAV_MESH_RENDER_MODE value: ' .. tostring(m), 2) end
      DEBUG.nav = m
    end,
    setShaderHotReloadEnabled = function(on) DEBUG.hot = on and true or false end,
    triggerShaderReload = function() toggled('shaders', true) end,
    -- Counted and said in the Scripts panel; no picture is written (Views -> Screenshot saves one).
    takeScreenshot = function() DEBUG.shots = DEBUG.shots + 1 toggled('screenshot', true) end,
    -- Every Lua script started again from its files (OpenMW keeps their onSave data; the
    -- Preview starts them as new).
    reloadLua = function() toggled('reload', true) end,
  }
end
end
-- openmw.postprocessing (player scripts): a shader is the data folders' `shaders/<name>.omwfx`, its
-- technique's description, version and author read from it; the chain is the ones enabled, in
-- order, and the uniforms a script sets are kept. The Preview draws with its own effects, so the
-- chain is said once, not drawn.
do
local shaders, chain = {}, {}
local Shader = {}
Shader.__index = Shader
local function inChain(sh) for i, x in ipairs(chain) do if x == sh then return i end end return nil end
function Shader:isEnabled() return inChain(self) ~= nil end
function Shader:enable(pos)
  if inChain(self) then return end
  pos = tonumber(pos)
  if pos and pos >= 1 and pos <= #chain + 1 then table.insert(chain, floor(pos), self) else chain[#chain + 1] = self end
  once('pp:' .. self.name, 'skip', 'post-processing shader ' .. self.name .. ' is in the chain for the scripts; the Preview does not draw .omwfx shaders')
end
function Shader:disable() local i = inChain(self) if i then table.remove(chain, i) end end
for _, k in ipairs({ 'Bool', 'Float', 'Int', 'Vector2', 'Vector3', 'Vector4', 'FloatArray', 'IntArray', 'Vector2Array', 'Vector3Array', 'Vector4Array' }) do
  Shader['set' .. k] = function(self, name, v)
    if type(name) ~= 'string' then error('Shader:set' .. k .. ': a uniform name', 2) end
    self.uniforms[name] = v
  end
end
packages['openmw.postprocessing'] = function()
  return {
    load = function(name)
      name = tostring(name or '')
      local sh = shaders[string.lower(name)]
      if sh then return sh end
      local path = 'shaders/' .. string.lower(name) .. '.omwfx'
      local text = sources[path] or hostAsk('@file', path)
      if type(text) ~= 'string' then error('Failed loading shader \'' .. name .. '\'', 2) end
      local tech = text:match('technique%s*(%b{})') or ''
      local function field(f) return tech:match(f .. '%s*=%s*"([^"]*)"') or '' end
      sh = setmetatable({ name = name, description = field('description'), version = field('version'), author = field('author'), uniforms = {} }, Shader)
      shaders[string.lower(name)] = sh
      return sh
    end,
    getChain = function() local t = {} for i, sh in ipairs(chain) do t[i] = sh end return t end,
  }
end
-- openmw.menu (menu scripts): the state is NoGame while the mods' menu scripts first run (as
-- OpenMW runs them before a game) and Running after; the Preview plays no save, so it has none to
-- list, load or write, and starts no new game.
local MENU_STATE = { NoGame = 0, Ended = 1, Running = 2 }
packages['openmw.menu'] = function()
  local function none(what) return function() once('menu:' .. what, 'skip', 'menu.' .. what .. ' is not done in the preview: it plays no save') end end
  return {
    STATE = MENU_STATE,
    getState = function() return S.gameStarted and MENU_STATE.Running or MENU_STATE.NoGame end,
    getCurrentSaveDir = function() return nil end,
    getSaves = function() return {} end,
    getAllSaves = function() return {} end,
    newGame = none('newGame'), loadGame = none('loadGame'), saveGame = none('saveGame'), deleteGame = none('deleteGame'),
    quit = function() packages['openmw.core']({ ctx = 'menu' }).quit() end,
  }
end
end
-- YAML read by the program (`luafiles`, serde-saphyr), as OpenMW's markup gives it: a table, or
-- an error for a file that is not there or not YAML.
packages['openmw.markup'] = function() return {
  decodeYaml = function(text)
    local v = hostAsk('@yamltext', tostring(text or ''), true)
    if v == nil and type(__wg_record) == 'function' then error('the text is not YAML', 2) end
    return v or {}
  end,
  loadYaml = function(path)
    local v = hostAsk('@yaml', string.lower(string.gsub(tostring(path), '\\', '/')))
    if v == nil and type(__wg_record) == 'function' then error('Can not open file ' .. tostring(path), 2) end
    return v or {}
  end,
} end
packages['openmw.world'] = function(inst)
  if inst.ctx ~= 'global' then error('openmw.world is only for global scripts', 3) end
  local function actors() local l = {} for k, d in pairs(S.objects) do if (d.tag == 'NPC_' or d.tag == 'CREA') and not d.gone and d.enabled ~= false then l[#l + 1] = handle(k) end end l[#l + 1] = handle('player') return l end
  -- activeActors is a plain list made when read: LuaJIT's # does not ask a table's __len.
  local world = {
    players = { handle('player') },
    getCellByName = function(n)
      for _, d in pairs(S.objects) do local c = d.cell if c and string.lower(c.name or '') == string.lower(n) then return cellOf(c) end end
      return cellOf({ name = n, ext = false })
    end,
    getExteriorCell = function(x, y) return cellOf({ name = '', ext = true, gx = x, gy = y }) end,
    getCellById = function(n) return cellOf({ name = n, ext = false }) end,
    cells = {},
    -- An object of a record, its type from the record (one world.createRecord made, or the load
    -- order's), not placed until teleported or moved into an inventory, as OpenMW's.
    createObject = function(id, n)
      made = made + 1
      local key = 'lua:' .. made
      local lid = string.lower(tostring(id))
      local r = S.created[lid] or hostRecord('', lid)
      local tag = r and (r.recordType or r.__tag) or ''
      S.objects[key] = { id = lid, count = n or 1, loose = true, enabled = true, tag = tag, model = r and r.model or nil, script = r and r.mwscript or nil }
      return handle(key)
    end,
    getObjectByFormId = function(id) return objectByFormId(id) end,
    getGameTime = function() return packages['openmw.core'](inst).getGameTime() end,
    getSimulationTime = function() return S.sim end,
    getGameTimeScale = function() return S.gameScale end,
    -- The ratio of game time to simulation time (the game's `timescale`): game timers waiting
    -- are kept at the time they were due in game time.
    setGameTimeScale = function(r)
      r = tonumber(r)
      if not r or r < 0 then error('world.setGameTimeScale: a ratio of 0 or more', 2) end
      for _, t in ipairs(timers) do
        if t.game and S.gameScale > 0 and r > 0 then t.at = S.sim + (t.at - S.sim) * S.gameScale / r end
      end
      S.gameScale = r
    end,
    getSimulationTimeScale = function() return S.simScale end,
    -- Simulation time runs this many times real time from the next frame (dt, timers, onUpdate).
    setSimulationTimeScale = function(r)
      r = tonumber(r)
      if not r or r < 0 then error('world.setSimulationTimeScale: a scale of 0 or more', 2) end
      S.simScale = r
    end,
    -- Paused while any tag is: simulation time and onUpdate stop, player scripts' onFrame and
    -- real-time timers go on (OpenMW's `LuaManager::mPausedTags`).
    isWorldPaused = function() return next(S.paused) ~= nil end,
    pause = function(tag) S.paused[tostring(tag or '')] = true end,
    unpause = function(tag) S.paused[tostring(tag or '')] = nil end,
    getPausedTags = function() local t = {} for k in pairs(S.paused) do t[k] = k end return t end,
    -- Game time forward by hours: the clock (the page's hour), the days, and the game timers
    -- waiting. Regeneration and the like are not run, as OpenMW's.
    advanceTime = function(hours)
      hours = tonumber(hours)
      if not hours or hours < 0 then error('world.advanceTime: hours, 0 or more', 2) end
      local h = S.hour + hours
      local days = floor(h / 24)
      S.hour = h - days * 24
      local DAYS = { 31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31 }
      for _ = 1, days do
        S.day = S.day + 1
        if S.day > DAYS[S.month] then S.day, S.month = 1, S.month + 1 if S.month > 12 then S.month, S.year = 1, S.year + 1 end end
      end
      local back = S.gameScale > 0 and hours * 3600 / S.gameScale or 0
      for _, t in ipairs(timers) do if t.game then t.at = t.at - back end end
      emit({ k = 'hour', v = S.hour })
    end,
    -- A record of the scripts' own (OpenMW's `world.createRecord`): a draft's fields under a new id
    -- (`generated:0x1`...), found by its type's `records` and `record` and placed by createObject.
    createRecord = function(draft)
      if type(draft) ~= 'table' or not rawget(draft, '__tag') then error('world.createRecord: a record draft (createRecordDraft) is needed', 2) end
      S.createdN = (S.createdN or 0) + 1
      local id = string.format('generated:0x%x', S.createdN)
      local r = {}
      for k, v in pairs(draft) do r[k] = v end
      r.id = id
      r.recordType = rawget(draft, '__tag')
      r.__tag = nil
      S.created[id] = r
      return r
    end,
    -- Every placed object of a record (and the player for 'player'), in a world space if one is given.
    getObjectsByRecordId = function(id, space)
      local want, out = string.lower(tostring(id or '')), {}
      if want == 'player' then return { handle('player') } end
      local sp = space and string.lower(tostring(space)) or nil
      for k, d in pairs(S.objects) do
        if d.id and d.cell and string.lower(d.id) == want and not d.gone then
          local c = d.cell
          local ws = c and (c.ext ~= false and 'sys::default' or string.lower(c.name or '')) or nil
          if not sp or ws == sp then out[#out + 1] = handle(k) end
        end
      end
      table.sort(out, function(a, b) return tostring(keyOf(a)) < tostring(keyOf(b)) end)
      return out
    end,
    -- Every object within range of a position (the player too).
    getObjectsInRange = function(pos, range)
      if type(pos) ~= 'table' then error('world.getObjectsInRange: a position', 2) end
      local r2, out = (tonumber(range) or 0) ^ 2, {}
      local function near(p) if not p then return false end local dx, dy, dz = p[1] - pos.x, p[2] - pos.y, p[3] - pos.z return dx * dx + dy * dy + dz * dz <= r2 end
      for k, d in pairs(S.objects) do if not d.gone and d.cell and near(d.pos) then out[#out + 1] = handle(k) end end
      table.sort(out, function(a, b) return tostring(keyOf(a)) < tostring(keyOf(b)) end)
      if near(S.player.pos) then table.insert(out, 1, handle('player')) end
      return out
    end,
    -- A model drawn once at a place (world.vfx.spawn), by the page as addVfx's are.
    vfx = { spawn = function(model, pos, opt)
      if type(model) ~= 'string' or model == '' then error('world.vfx.spawn: a model path', 2) end
      if type(pos) ~= 'table' and type(pos) ~= 'userdata' then error('world.vfx.spawn: a position', 2) end
      opt = type(opt) == 'table' and opt or {}
      emit({ k = 'vfx', model = model, pos = { pos.x, pos.y, pos.z }, scale = tonumber(opt.scale) or 1, loop = opt.loop == true, id = tostring(opt.vfxId or '') })
    end,
    -- Every one spawned with that vfxId ('': every one spawned without one).
    remove = function(id) emit({ k = 'vfxStop', id = tostring(id or ''), world = true }) end },
    _runStandardActivationAction = function(o, by) emit({ k = 'activate', key = keyOf(o), by = keyOf(by) }) end,
    mwscript = {
      getGlobalVariables = function()
        return setmetatable({}, {
          __index = function(_, n) local g = S.globals[string.lower(n)] if g then return g.v end if string.lower(n) == 'gamehour' then return S.hour end end,
          __newindex = function(_, n, v)
            local k = string.lower(n)
            if k == 'gamehour' then S.hour = v emit({ k = 'hour', v = v }) return end
            local g = S.globals[k]
            if not g then error('no global variable ' .. tostring(n), 2) end
            g.v = (g.kind == 'f') and v or (v >= 0 and floor(v) or -floor(-v))
            emit({ k = 'global', name = k, v = g.v })
          end,
        })
      end,
      getLocalScript = function(o)
        local k = keyOf(o)
        local m = S.mwlocals[k]
        if not m then return nil end
        return { recordId = m.script, object = o, variables = setmetatable({}, {
          __index = function(_, n) return m.vars[string.lower(n)] end,
          __newindex = function(_, n, v) m.vars[string.lower(n)] = v emit({ k = 'mwlocal', key = k, name = string.lower(n), v = v }) end }) }
      end,
      -- A global MWScript the Scripts panel runs (StartScript), with its locals; nil for
      -- one not started, as in OpenMW.
      getGlobalScript = function(id)
        local m = S.mwlocals['global:' .. string.lower(tostring(id))]
        if not m then return nil end
        local k = 'global:' .. string.lower(tostring(id))
        return { recordId = m.script, isRunning = true, variables = setmetatable({}, {
          __index = function(_, n) return m.vars[string.lower(n)] end,
          __newindex = function(_, n, v) m.vars[string.lower(n)] = v emit({ k = 'mwlocal', key = k, name = string.lower(n), v = v }) end }) }
      end,
    },
  }
  return setmetatable(world, { __index = function(_, k) if k == 'activeActors' then return actors() end end })
end
-- The actor functions OpenMW's own ai.lua calls (`self:_startAi...`), answered from the scene.
local function aiOf(key)
  local a = S.actors[key] or {}
  local p = a.ai
  if a.combat then return { type = 'Combat', target = handle(a.combat) } end
  if not p or p.done then return nil end
  local T = ({ wander = 'Wander', travel = 'Travel', follow = 'Follow', escort = 'Escort', activate = 'Activate' })[p.kind] or p.kind
  local d = p.dest
  return { type = T, target = p.target and handle(p.target) or nil, destPosition = d and v3(d[1], d[2], d[3]) or nil, distance = p.distance, duration = p.duration, isRepeat = false, sideWithTarget = false }
end
local function startAi(key, kind, o)
  local a = S.actors[key] or { hp = 100, mp = 100, fp = 100, max = { 100, 100, 100 }, items = {} }
  S.actors[key] = a
  if kind == 'combat' then a.combat = o.target emit({ k = 'combat', key = key, target = o.target }) return end
  a.ai = { kind = kind, target = o.target, dest = o.dest, distance = o.distance, duration = o.duration, done = false }
  emit({ k = 'ai', key = key, kind = kind, opt = o })
end
local function selfInternals(key)
  local function tk(t) return keyOf(t) end
  local function dv(p) return p and { p.x, p.y, p.z } or nil end
  return {
    _startAiCombat = function(_, target) startAi(key, 'combat', { target = tk(target) }) end,
    _startAiPursue = function(_, target) startAi(key, 'follow', { target = tk(target) }) end,
    _startAiFollow = function(_, target, cellId, duration, dest) startAi(key, 'follow', { target = tk(target), duration = duration, dest = (dest and (dest.x ~= 0 or dest.y ~= 0 or dest.z ~= 0)) and dv(dest) or nil }) end,
    _startAiEscort = function(_, target, cell, duration, dest) startAi(key, 'escort', { target = tk(target), duration = duration, dest = dv(dest) }) end,
    -- The idle chances, when a script gives them (`idle = { idle2 = 60, ... }`), as eight numbers.
    _startAiWander = function(_, distance, duration, idle)
      local c = nil
      if type(idle) == 'table' then c = {} for n = 2, 9 do c[n - 1] = tonumber(idle['idle' .. n] or idle['Idle' .. n] or idle[n - 1]) or 0 end end
      startAi(key, 'wander', { distance = distance, duration = duration, idle = c })
    end,
    _startAiTravel = function(_, dest) startAi(key, 'travel', { dest = dv(dest) }) end,
    _getActiveAiPackage = function() return aiOf(key) end,
    _isFleeing = function() return false end,
    _iterateAndFilterAiSequence = function(_, filter)
      local p = aiOf(key)
      if p and not filter(p) then
        local a = S.actors[key]
        if a then a.ai = nil a.combat = nil end
        emit({ k = 'aiClear', key = key })
      end
    end,
    _enableLuaAnimations = function() end,
  }
end
packages['openmw.self'] = function(inst)
  if inst.ctx == 'global' then error('openmw.self is only for local scripts', 3) end
  local o = handle(inst.key)
  local extra = selfInternals(inst.key)
  -- `self.controls` and `self:enableAI` (OpenMW's Lua controls, actors.cpp `mDisableAI`): one
  -- table an actor's scripts share, and whether the engine's AI drives it; sent to the page
  -- each frame they say anything (`__wg_step`), which moves the actor by them.
  S.controls[inst.key] = S.controls[inst.key] or { movement = 0, sideMovement = 0, yawChange = 0, pitchChange = 0, run = false, jump = false, sneak = false, use = 0 }
  local s = setmetatable({ controls = S.controls[inst.key],
    object = o, ATTACK_TYPE = { NoAttack = 0, Any = 1, Chop = 2, Slash = 3, Thrust = 4 },
    -- Whether the engine processes it: an object of the scene that is there and enabled.
    isActive = function() local d = obj_of(inst.key) return d ~= nil and not d.gone and d.enabled ~= false end,
    enableAI = function(_, on)
      local off = on == false
      if (S.aiOff[inst.key] or false) ~= off then S.aiOff[inst.key] = off emit({ k = 'aiEnable', key = inst.key, on = not off }) end
    end }, {
    __index = function(_, n) if extra[n] then return extra[n] end local f = Obj[n] if type(f) == 'function' then return function(_, ...) return f(o, ...) end end return o[n] end,
    __newindex = function(t, n, v) if n == 'enabled' then error('a local script cannot disable its own object; send a global event', 2) end rawset(t, n, v) end,
    __eq = function(a, b) return keyOf(a) == keyOf(b) end,
    __tostring = function() return tostring(o) end,
  })
  rawset(s, '__key', inst.key)
  return s
end
-- An object by its form id: the preview's object ids (`object.id`) are the scene's keys, so an
-- id a script read from an object finds it again; nil for one not in the scene.
objectByFormId = function(id)
  local k = tostring(id or '')
  if k == 'player' then return handle('player') end
  local d = S.objects[k]
  if not d or d.gone then return nil end
  return handle(k)
end
-- nearby.castRay: the scene's collision shapes and the land; `ignore` an object (or a list).
local function castRay(from, to, opt)
  if not RAY then once('castRay', 'skip', 'nearby.castRay: no collision to cast against') return { hit = false } end
  local ig = opt and opt.ignore
  if type(ig) == 'table' and not rawget(ig, '__key') and ig[1] then ig = ig[1] end
  -- What it hits: World, Door, Actor and HeightMap unless it says (OpenMW's Default).
  local mask = (opt and tonumber(opt.collisionType)) or 15
  local x, y, z, nx, ny, nz, k = RAY(from.x, from.y, from.z, to.x, to.y, to.z, keyOf(ig), mask)
  if not x then return { hit = false } end
  return { hit = true, hitPos = v3(x, y, z), hitNormal = v3(nx, ny, nz), hitObject = k and handle(k) or nil }
end
packages['openmw.nearby'] = function(inst)
  if inst.ctx == 'global' then error('openmw.nearby is only for local scripts', 3) end
  local kinds = { actors = { NPC_ = true, CREA = true }, items = { ARMO = true, BOOK = true, CLOT = true, INGR = true, MISC = true, ALCH = true, WEAP = true, APPA = true, LOCK = true, PROB = true, REPA = true, LIGH = true },
    doors = { DOOR = true }, activators = { ACTI = true }, containers = { CONT = true } }
  return setmetatable({
    castRay = function(from, to, opt) return castRay(from, to, opt) end,
    castRenderingRay = function(from, to, opt) return castRay(from, to, opt) end,
    -- The async one answers at once: the preview's ray is the same cast.
    asyncCastRenderingRay = function(cb, from, to, opt) local r = castRay(from, to, opt) if type(cb) == 'function' then cb(r) elseif type(cb) == 'table' and cb.fn then cb.fn(r) end end,
    castNavigationRay = function(from, to) return to end,
    getObjectByFormId = function(id) return objectByFormId(id) end,
    findNearestNavMeshPosition = function(p) return p end,
    findRandomPointAroundCircle = function(p, r) local a, d = math.random() * 2 * math.pi, math.random() * (r or 0) return v3(p.x + d * math.cos(a), p.y + d * math.sin(a), p.z) end,
    players = { handle('player') },
    COLLISION_TYPE = { World = 1, Door = 2, Actor = 4, HeightMap = 8, Projectile = 16, Water = 32, Default = 15, AnyPhysical = 63, Camera = 64, VisualOnly = 128 },
    findPath = function() return 1, {} end,
    -- OpenMW's own values (components/detournavigator/flags.hpp).
    NAVIGATOR_FLAGS = { Walk = 1, Swim = 2, OpenDoor = 4, UsePathgrid = 8 }, FIND_PATH_STATUS = { Success = 0 },
  }, { __index = function(_, n)
    local want = kinds[n]
    if not want then return nil end
    local out = {}
    for k, d in pairs(S.objects) do if want[d.tag or ''] and not d.gone and d.enabled ~= false then out[#out + 1] = handle(k) end end
    if n == 'actors' then out[#out + 1] = handle('player') end
    return out
  end })
end
packages['openmw.types'] = function() return types end
-- openmw.animation: the groups played on the object's mesh in the Preview (73_wg_scripts.js
-- `playAnim`), on the bone groups `blendMask` names, a queued one after what plays there.
-- The page says what each bone group plays (`anims`: four names, '' for the idle), so
-- isPlaying turns false when a group ends there. The options are OpenMW's
-- (apps/openmw/mwlua/animationbindings.cpp): `loops` (playQueued's default is for ever),
-- `speed`, `startKey` and `stopKey` (the stretch between two of the group's text keys),
-- `startPoint` (how far into it to start), `forceLoop`, `blendMask`; `priority` and
-- `autoDisable` are not drawn. On an actor drawn live the change of group is crossfaded on the
-- page by OpenMW's blending rules (78_wg_animblend.js), by the group and start key played;
-- anything else changes group at once, with the scene drawn again.
packages['openmw.animation'] = function(inst)
  -- Bit i of a mask, in arithmetic: LuaJIT (Lua 5.1) has no bitwise operators.
  local function bit(mask, i) return math.floor(mask / 2 ^ (i - 1)) % 2 == 1 end
  local function slots(k) local s = S.anims[k] if type(s) ~= 'table' then s = { '', '', '', '' } S.anims[k] = s end return s end
  local function play(o, group, opt, queued)
    local k = keyOf(o)
    if type(group) ~= 'string' then error('animation: the group name must be a string', 3) end
    if opt ~= nil and type(opt) ~= 'table' then error('animation: the options must be a table', 3) end
    if not k or k == 'player' then return end
    opt = opt or {}
    local loops = tonumber(opt.loops)
    if loops == nil then loops = queued and math.huge or 0 end
    if loops < 0 then error('animation: loops must not be negative', 3) end
    if loops == math.huge or loops >= 4294967295 or opt.forceLoop then loops = -1 end
    local speed = tonumber(opt.speed) or 1
    if speed < 0 then error('animation: speed must not be negative', 3) end
    local startPoint = tonumber(opt.startPoint) or 0
    startPoint = math.max(0, math.min(1, startPoint))
    local startKey = opt.startKey ~= nil and string.lower(tostring(opt.startKey)) or 'start'
    local stopKey = opt.stopKey ~= nil and string.lower(tostring(opt.stopKey)) or 'stop'
    local mask = tonumber(opt.blendMask) or 15
    if mask <= 0 or mask > 15 then mask = 15 end
    local s = slots(k)
    local busy = false
    for i = 1, 4 do if bit(mask, i) and s[i] ~= '' then busy = true end end
    if not (queued and busy) then for i = 1, 4 do if bit(mask, i) then s[i] = group end end end
    emit({ k = 'anim', key = k, group = group, loops = loops, speed = speed, mask = mask, queued = queued or nil,
      startKey = startKey ~= 'start' and startKey or nil, stopKey = stopKey ~= 'stop' and stopKey or nil,
      startPoint = startPoint > 0 and startPoint or nil })
  end
  local function playing(o, group)
    local s = S.anims[keyOf(o)]
    if type(s) ~= 'table' then return false end
    for i = 1, 4 do
      if s[i] ~= '' and (group == nil or string.lower(s[i]) == string.lower(group)) then return true end
    end
    return false
  end
  local function cancel(o, group)
    local k = keyOf(o)
    if not playing(o, group) then return end
    local s = slots(k)
    for i = 1, 4 do if group == nil or string.lower(s[i]) == string.lower(group) then s[i] = '' end end
    emit({ k = 'animStop', key = k, group = group })
  end
  -- BONE_GROUP is 1-based, as OpenMW gives it; 0 is read as the lower body.
  local function active(o, bg) local s = S.anims[keyOf(o)] if type(s) ~= 'table' then return '' end return s[math.max(1, math.min(4, tonumber(bg) or 1))] or '' end
  return setmetatable({
    playBlended = function(o, group, opt) play(o, group, opt, false) end,
    playQueued = function(o, group, opt) play(o, group, opt, true) end,
    cancel = function(o, group) cancel(o, group) end,
    clearAnimationQueue = function(o, clearScripted) local k = keyOf(o) if k then emit({ k = 'animClear', key = k }) if clearScripted then cancel(o, nil) end end end,
    isPlaying = function(o, group) return playing(o, group) end,
    getActiveGroup = function(o, bg) return active(o, bg) end,
    hasAnimation = function(o) local d = obj_of(keyOf(o)) return d ~= nil and (d.tag == 'NPC_' or d.tag == 'CREA' or d.tag == 'ACTI' or d.tag == 'CONT' or d.tag == 'DOOR' or d.tag == 'LIGH') end,
    -- Which groups a `.kf` has is the page's to know; a group it lacks is reported there when played.
    hasGroup = function(o) return true end,
    hasBone = function() return true end,
    getCurrentTime = function(o, group) return playing(o, group) and 0 or -1 end,
    getCompletion = function(o, group) if playing(o, group) then return 0 end return nil end,
    getLoopCount = function() return 0 end,
    getSpeed = function() return 1 end,
    setSpeed = function() end,
    setLoopingEnabled = function() end,
    skipAnimationThisFrame = function() end,
    -- A model drawn on the object by the page (74_wg_lua.js `vfxAdd`). OpenMW's
    -- Animation::addEffect: a looping one with the same vfxId on the same bone that is still
    -- on is not added again; removeVfx takes off every one with that id.
    addVfx = function(o, model, opt)
      local k = keyOf(o)
      if not k then error('animation.addVfx: a game object', 2) end
      if type(model) ~= 'string' or model == '' then error('animation.addVfx: a model path', 2) end
      if opt ~= nil and type(opt) ~= 'table' then error('animation.addVfx: the options must be a table', 2) end
      opt = opt or {}
      local id, bone, loop = tostring(opt.vfxId or ''), tostring(opt.boneName or ''), opt.loop == true
      S.vfx[k] = S.vfx[k] or {}
      if loop and S.vfx[k][id .. '|' .. bone] then return end
      if loop then S.vfx[k][id .. '|' .. bone] = id end
      emit({ k = 'vfx', key = k, model = model, id = id, loop = loop, bone = bone ~= '' and bone or nil })
    end,
    removeVfx = function(o, id)
      local k = keyOf(o)
      if not k then error('animation.removeVfx: a game object', 2) end
      id = tostring(id or '')
      for x, i in pairs(S.vfx[k] or {}) do if i == id then S.vfx[k][x] = nil end end
      emit({ k = 'vfxStop', key = k, id = id })
    end,
    removeAllVfx = function(o)
      local k = keyOf(o)
      if not k then error('animation.removeAllVfx: a game object', 2) end
      S.vfx[k] = nil
      emit({ k = 'vfxStop', key = k })
    end,
    PRIORITY = { Default = 0, WeaponLowerBody = 1, SneakIdleLowerBody = 2, SwimIdle = 3, Jump = 4, Movement = 5, Hit = 6, Weapon = 7, Block = 8, Knockdown = 9, Torch = 10, Storm = 11, Death = 12, Scripted = 13 },
    BLEND_MASK = { LowerBody = 1, Torso = 2, LeftArm = 4, RightArm = 8, UpperBody = 14, All = 15 },
    BONE_GROUP = { LowerBody = 1, Torso = 2, LeftArm = 3, RightArm = 4 },
  }, { __index = function(_, n) once('anim:' .. tostring(n), 'skip', 'animation.' .. tostring(n) .. ' is not run in the preview') return function() end end })
end
packages['openmw.ambient'] = function(inst)
  if inst.ctx ~= 'player' and inst.ctx ~= 'menu' then error('openmw.ambient is only for player and menu scripts', 3) end
  return {
    playSound = function(id, opt) emit({ k = 'sound', id = id, vol = opt and opt.volume }) end,
    playSoundFile = function(f) emit({ k = 'say', file = f, key = 'player' }) end,
    stopSound = function() end, stopSoundFile = function() end,
    isSoundPlaying = function(id) return S.sounds['player|' .. string.lower(id)] == true end,
    isSoundFilePlaying = function() return false end,
    streamMusic = function(path) S.musicPlaying = true emit({ k = 'music', path = path }) end,
    stopMusic = function() S.musicPlaying = false emit({ k = 'stopMusic' }) end,
    isMusicPlaying = function() return S.musicPlaying end,
    say = function(file, text) S.sounds['player|*say'] = true emit({ k = 'say', file = file, key = 'player', text = text }) end,
    stopSay = function() end, isSayActive = function() return S.sounds['player|*say'] == true end,
  }
end
-- ui.create: each element's layout, its templates resolved as OpenMW resolves them, sent
-- to the page to draw (`{k = 'ui', id, layer, tree}`); a click or a typed text comes back
-- and calls the element's own event callback.
local uiElements, uiNext = {}, 0        -- id -> element
local uiNodes = {}                      -- id -> {path -> layout node} (for the events)
local Content = {}
-- A content's children by name too (`layout.content.title`), as OpenMW's: found by looking, so that
-- `pairs` over one gives its children only, and a child moved or renamed is still the right one.
local function contentAt(t, name)
  for i, x in ipairs(t) do
    if type(x) == 'table' and (x.name == name or (type(rawget(x, 'layout')) == 'table' and x.layout.name == name)) then return i end
  end
end
Content.__index = function(t, k) if Content[k] then return Content[k] end local i = type(k) == 'string' and contentAt(t, k) return i and rawget(t, i) or nil end
Content.__newindex = function(t, k, v)
  if type(k) == 'string' then
    k = contentAt(t, k)
    if not k then error('no such child in the content', 2) end
    if v == nil then table.remove(t, k) return end
  end
  rawset(t, k, v)
end
function Content:add(v) self[#self + 1] = v return #self end
function Content:insert(i, v) table.insert(self, i, v) end
function Content:indexOf(v) for i, x in ipairs(self) do if x == v or (type(v) == 'string' and type(x) == 'table' and x.name == v) then return i end end return nil end
local function uiContent(t)
  local c = setmetatable({}, Content)
  for _, v in ipairs(t or {}) do c:add(v) end
  return c
end
local function isElement(v) return type(v) == 'table' and rawget(v, '__wgElement') ~= nil end
local function plain(v)
  local mt = getmetatable(v)
  if mt == V2 or mt == V3 then return { x = v.x, y = v.y, z = v.z } end
  if type(v) == 'table' and v.__texture then return { path = v.path, offset = v.offset and plain(v.offset), size = v.size and plain(v.size) } end
  if type(v) == 'table' and v.r and v.g and v.b then return { r = v.r, g = v.g, b = v.b, a = v.a or 1 } end
  if type(v) == 'function' or type(v) == 'userdata' then return nil end
  if type(v) == 'table' then local o = {} for k, x in pairs(v) do if type(k) == 'string' then o[k] = plain(x) end end return o end
  return v
end
-- A node as drawn: its template under it (template props first, the node's own over them;
-- the node's content into the template's `external.slot`).
local resolve
local resolving   -- the window being sent: an element inside it is drawn as part of it
resolve = function(node, nodes, path, depth)
  if depth > 40 then return nil end
  if isElement(node) then
    if resolving and node ~= resolving then rawset(node, '__inside', resolving) end
    return resolve(node.layout or {}, nodes, path, depth + 1)
  end
  if type(node) ~= 'table' then return nil end
  local tpl = node.template
  local typ = node.type or (tpl and tpl.type) or 'Widget'
  local props = {}
  if tpl and tpl.props then for k, v in pairs(tpl.props) do props[k] = v end end
  for k, v in pairs(node.props or {}) do props[k] = v end
  local out = { type = typ, props = plain(props), name = node.name, path = path, events = json.array() }
  for k in pairs(node.events or {}) do out.events[#out.events + 1] = k end
  nodes[path] = node
  local kids = json.array()
  local function add(list, at)
    for i, c in ipairs(list or {}) do
      local r = resolve(c, nodes, path .. '.' .. at .. i, depth + 1)
      if r then kids[#kids + 1] = r end
    end
  end
  if tpl and tpl.content then
    -- The template's content, with this node's content where the template takes it.
    local function walk(list, at)
      for i, c in ipairs(list) do
        if type(c) == 'table' and c.external and c.external.slot then
          local r = resolve({ type = c.type, props = c.props, template = c.template, name = c.name }, nodes, path .. '.' .. at .. i, depth + 1)
          if r then
            local inner = json.array()
            for k, x in ipairs(node.content or {}) do local rr = resolve(x, nodes, path .. '.s' .. k, depth + 1) if rr then inner[#inner + 1] = rr end end
            r.content = inner
            kids[#kids + 1] = r
          end
        else
          local r = resolve(c, nodes, path .. '.' .. at .. i, depth + 1)
          if r then kids[#kids + 1] = r end
        end
      end
    end
    walk(tpl.content, 't')
  else
    add(node.content, 'c')
  end
  out.content = kids
  return out
end
-- The windows to draw at the end of this call, as OpenMW renders a created or updated element
-- at the end of the frame: what a script adds to one's content after `ui.create` (the
-- compass's parts) is drawn with it.
local uiPending, uiOrder = {}, {}
local uiSendNow, uiFlush
local function uiSend(el)
  if not uiPending[el] then uiPending[el] = true uiOrder[#uiOrder + 1] = el end
end
uiFlush = function()
  local list = uiOrder
  uiPending, uiOrder = {}, {}
  for _, el in ipairs(list) do if not el.__gone then uiSendNow(el) end end
end
uiSendNow = function(el)
  local nodes = {}
  resolving = el
  local tree = resolve(el.layout or {}, nodes, 'r', 0)
  resolving = nil
  uiNodes[el.__id] = nodes
  emit({ k = 'ui', id = el.__id, layer = (el.layout and el.layout.layer) or 'Windows', tree = tree })
end
local Element = {}
Element.__index = Element
-- An element is drawn as OpenMW draws it: one with a layer is a window of its own; one put in
-- another's content is part of that window, so updating it draws that window again (with it
-- where its parent puts it). Sent alone it was laid out against the whole screen: BetterBars'
-- health bar, `relativeSize = v2(0, 1)`, ran down the screen's left side; the compass's strip
-- and cell name were drawn apart from it. One in no window and with no layer is not drawn.
function Element:update()
  if self.__gone then return end
  local top = self
  for _ = 1, 40 do
    if top.layout and top.layout.layer then break end
    local up = rawget(top, '__inside')
    if not up then break end
    top = up
  end
  if top.__gone or not (top.layout and top.layout.layer) then return end
  uiSend(top)
end
function Element:destroy() if not self.__gone then self.__gone = true uiElements[self.__id] = nil uiNodes[self.__id] = nil emit({ k = 'uiDestroy', id = self.__id }) end end

-- A click or typed text from the page: the node's own callback, as OpenMW calls it.
function __wg_ui_event(id, path, event, x, y, text, at)
  local node = uiNodes[id] and uiNodes[id][path]
  local cb = node and node.events and node.events[event]
  if not cb then return end
  local el = uiElements[id]
  local fn = type(cb) == 'table' and cb.fn or cb
  local arg
  if event == 'textChanged' then arg = text
  elseif event == 'keyPress' or event == 'keyRelease' then arg = { code = x or 0, symbol = text or '', withShift = y == 1, withCtrl = false, withAlt = false, withSuper = false }
  elseif event == 'focusGain' or event == 'focusLoss' then arg = nil
  else arg = { position = v2(at and at.sx or x or 0, at and at.sy or y or 0), offset = v2(x or 0, y or 0), button = at and at.b or 1 } end
  call(el and el.__inst or { path = 'ui' }, fn, arg, node)
end

-- OpenMW's layers (files/data/mygui/openmw_layers.xml), each the screen's size: `ui.layers[1].size`,
-- `ui.layers.indexOf('Modal')` (BetterBars, HUDweaponCharge).
local LAYERS = { 'Scene', 'HUD', 'Windows', 'Debug', 'Notification', 'Popup', 'DragAndDrop', 'MessageBox', 'Modal', 'Tooltip', 'Console', 'LoadingScreen', 'Pointer', 'Video', 'Settings' }
local function uiLayers()
  local size = v2(S.screen and S.screen[1] or 1920, S.screen and S.screen[2] or 1080)
  local l = {}
  for i, n in ipairs(LAYERS) do l[i] = { name = n, size = size } end
  l.indexOf = function(name) for i, n in ipairs(LAYERS) do if n == name then return i end end return nil end
  l.insertAfter = function(after, name) if not l.indexOf(name) then table.insert(LAYERS, (l.indexOf(after) or #LAYERS) + 1, name) end end
  l.insertBefore = function(before, name) if not l.indexOf(name) then table.insert(LAYERS, l.indexOf(before) or 1, name) end end
  return l
end
packages['openmw.ui'] = function(inst)
  if inst.ctx ~= 'player' and inst.ctx ~= 'menu' then error('openmw.ui is only for player scripts', 3) end
  local any = setmetatable({}, { __index = function(_, k) return k end })
  return {
    showMessage = function(t) emit({ k = 'msg', text = tostring(t) }) end,
    -- The cursor as a script sets it (the page's own pointer is not changed): its position,
    -- whether it shows, its mode and its picture (`ui.cursor` makes one).
    getCursorPosition = function() return S.cursorPos or util.vector2(0, 0) end,
    setCursorPosition = function(p) S.cursorPos = p end,
    getCursorVisible = function() return S.cursorVisible ~= false end,
    setCursorVisible = function(v) S.cursorVisible = v ~= false end,
    getCursorMode = function() return S.cursorMode or 0 end,
    setCursorMode = function(m) S.cursorMode = m end,
    cursor = function(opt)
      if type(opt) ~= 'table' or type(opt.path) ~= 'string' then error('ui.cursor: options with a path', 2) end
      return { path = opt.path, hotspot = opt.hotspot or util.vector2(0, 0), size = opt.size or util.vector2(32, 32), rotation = tonumber(opt.rotation) or 0 }
    end,
    getCursor = function() return S.cursor end,
    setCursor = function(c) S.cursor = c end,
    -- The elements made and not destroyed, in the order they were made.
    getElements = function()
      local ids, out = {}, {}
      for id in pairs(uiElements) do ids[#ids + 1] = id end
      table.sort(ids)
      for i, id in ipairs(ids) do out[i] = uiElements[id] end
      return out
    end,
    -- A page of the game's script settings (`I.Settings` registers its own): kept by key for
    -- the scripts; the Scripts panel's settings list draws from the storage groups.
    registerSettingsPage = function(page)
      if type(page) ~= 'table' or page.key == nil then error('ui.registerSettingsPage: a page with a key', 2) end
      S.settingsPages = S.settingsPages or {}
      S.settingsPages[tostring(page.key)] = page
    end,
    removeSettingsPage = function(page) if S.settingsPages and type(page) == 'table' then S.settingsPages[tostring(page.key)] = nil end end,
    -- The console (OpenMW's console/*.lua): its lines go to the Scripts panel's console, which
    -- sends what is typed there back as onConsoleCommand with this mode and selected object.
    printToConsole = function(t, c)
      local hex = type(c) == 'table' and c.asHex and c:asHex() or 'ffffff'
      emit({ k = 'console', text = tostring(t), color = hex })
    end,
    setConsoleMode = function(m) S.consoleMode = tostring(m or '') emit({ k = 'consoleMode', mode = S.consoleMode }) end,
    getConsoleMode = function() return S.consoleMode or '' end,
    setConsoleSelectedObject = function(o)
      if o ~= nil and not keyOf(o) then error('Game object expected', 2) end
      S.consoleSel = o ~= nil and keyOf(o) or nil
    end,
    create = function(layout)
      uiNext = uiNext + 1
      local el = setmetatable({ layout = layout, __id = 'e' .. uiNext, __inst = inst, __wgElement = true, __type = { name = 'LuaUi::Element' } }, Element)
      uiElements[el.__id] = el
      -- Only a top-level element is drawn by itself; one inside another's content is drawn
      -- with that one (and sent again when it is).
      if layout and layout.layer then uiSend(el) end
      return el
    end,
    updateAll = function() for _, el in pairs(uiElements) do if el.layout and el.layout.layer then uiSend(el) end end end,
    content = uiContent,
    TYPE = { Widget = 'Widget', Text = 'Text', TextEdit = 'TextEdit', Image = 'Image', Flex = 'Flex', Container = 'Container', Window = 'Window' },
    ALIGNMENT = { Start = 'Start', Center = 'Center', End = 'End' },
    -- windowmanager.hpp's sConsoleColor_*.
    CONSOLE_COLOR = { Default = util.color.hex('FFFFFF'), Error = util.color.hex('FF2222'), Success = util.color.hex('FF00FF'), Info = util.color.hex('AAAAAA') },
    WINDOW = any, MODE = any,
    texture = function(t) return { path = t.path, offset = t.offset, size = t.size, __texture = true } end,
    layers = uiLayers(),
    screenSize = function() return v2(S.screen and S.screen[1] or 1920, S.screen and S.screen[2] or 1080) end,
    _getMenuTransparency = function() return 1 end,
    _getDefaultFontSize = function() return 16 end,
    -- The HUD: the scripts' own elements on the HUD layer, shown or hidden over the Preview
    -- (75_wg_luaui.js); the game's own HUD (bars, compass, map) is not drawn there.
    _setHudVisibility = function(v) v = v ~= false if v ~= (S.hud ~= false) then S.hud = v emit({ k = 'hud', on = v }) end end,
    _isHudVisible = function() return S.hud ~= false end,
    -- What OpenMW's own ui.lua (I.UI) asks: no game windows, so no modes open.
    _getAllUiModes = function() local m = {} for _, n in ipairs({ 'Alchemy', 'Barter', 'Book', 'Companion', 'Container', 'Dialogue', 'Enchanting', 'Interface', 'Journal',
      'LevelUp', 'Loading', 'MainMenu', 'Merchant', 'QuickKeysMenu', 'Recharge', 'Repair', 'Rest', 'Scroll', 'SpellBuying', 'SpellCreation', 'Training', 'Travel' }) do m[n] = n end return m end,
    _getAllWindowIds = function() local m = {} for _, n in ipairs({ 'Alchemy', 'Barter', 'Book', 'Companion', 'Container', 'Dialogue', 'Inventory', 'Journal', 'Magic',
      'Map', 'QuickKeys', 'Recharge', 'Repair', 'Scroll', 'SpellBuying', 'SpellCreation', 'Stats', 'Training', 'Travel' }) do m[n] = n end return m end,
    _getAllowedWindows = function() return {} end, _setWindowDisabled = function() end, _isWindowVisible = function() return false end,
    _setUiModeStack = function() end, _getUiModeStack = function() return {} end,
    _showInteractiveMessage = function(t) emit({ k = 'msg', text = tostring(t) }) end,
  }
end
packages['openmw.camera'] = function(inst)
  if inst.ctx ~= 'player' then error('openmw.camera is only for player scripts', 3) end
  -- The Preview's camera is the page's: its own walk and orbit decide where it looks, and the
  -- player's eyes are where it is (apps/openmw/mwlua/camerabindings.cpp for the calls). What a
  -- script sets that only the game's camera can do - the mode, a static position, the view's
  -- own yaw, pitch and roll - is kept for the scripts to read back and said once in the log;
  -- the extra angles, offsets, field of view, view distance and collision type are kept the
  -- same way (OpenMW's own camera.lua sets them every frame). The angles are OpenMW's Lua
  -- ones: a positive pitch looks down, a positive yaw turns right.
  S.camera = S.camera or { mode = 1, roll = 0, extra = { 0, 0, 0 }, tpd = 192, fpo = v3(0, 0, 0), focal = v2(0, 0), focalSpeed = 1, proj = v2(0, 0),
    collision = 0, fov = math.rad(60), view = 7168, crosshair = true }
  local C = S.camera
  local function eye() local p = S.player.pos return v3(p[1], p[2], p[3] + 116) end
  local function said(what) once('camera:' .. what, 'skip', 'camera.' .. what .. ': kept for the scripts; the Preview\'s view stays its own camera') end
  local function num(v, what) v = tonumber(v) if not v or v ~= v or v == math.huge or v == -math.huge then error('camera.' .. what .. ': a finite number', 3) end return v end
  local function forward()
    local y, p = S.player.yaw or 0, S.player.pitch or 0
    return v3(math.sin(y) * math.cos(p), math.cos(y) * math.cos(p), -math.sin(p))
  end
  return { MODE = { Static = 0, FirstPerson = 1, ThirdPerson = 2, Vanity = 3, Preview = 4 },
    getMode = function() return C.mode end, getQueuedMode = function() return nil end,
    setMode = function(m, force) m = tonumber(m) if m and m ~= C.mode then C.mode = m said('setMode') end end,
    getPosition = function() return C.static or eye() end, getTrackedPosition = eye,
    -- World to view, as OSG's view matrix: x to the right, y up, the view looking down -z, from
    -- the camera's position along where the page's camera looks.
    getViewTransform = function()
      local f = forward()
      local y = S.player.yaw or 0
      local r = v3(math.cos(y), -math.sin(y), 0)
      local u = r:cross(f)
      local m = { r.x, r.y, r.z, u.x, u.y, u.z, -f.x, -f.y, -f.z }
      local p = C.static or eye()
      return setmetatable({ m = m, o = v3(-(m[1] * p.x + m[2] * p.y + m[3] * p.z), -(m[4] * p.x + m[5] * p.y + m[6] * p.z), -(m[7] * p.x + m[8] * p.y + m[9] * p.z)) }, T)
    end,
    getYaw = function() return S.player.yaw or 0 end, getPitch = function() return S.player.pitch or 0 end, getRoll = function() return C.roll end,
    setYaw = function(v) num(v, 'setYaw') said('setYaw') end, setPitch = function(v) num(v, 'setPitch') said('setPitch') end,
    setRoll = function(v) C.roll = num(v, 'setRoll') said('setRoll') end,
    setStaticPosition = function(p) C.static = p said('setStaticPosition') end,
    getExtraPitch = function() return C.extra[1] end, getExtraYaw = function() return C.extra[2] end, getExtraRoll = function() return C.extra[3] end,
    setExtraPitch = function(v) C.extra[1] = num(v, 'setExtraPitch') end, setExtraYaw = function(v) C.extra[2] = num(v, 'setExtraYaw') end,
    setExtraRoll = function(v) C.extra[3] = num(v, 'setExtraRoll') end,
    getThirdPersonDistance = function() return C.tpd end, setPreferredThirdPersonDistance = function(d) C.tpd = num(d, 'setPreferredThirdPersonDistance') end,
    getFirstPersonOffset = function() return C.fpo end, setFirstPersonOffset = function(v) C.fpo = v end,
    getFocalPreferredOffset = function() return C.focal end, setFocalPreferredOffset = function(v) C.focal = v end,
    getFocalTransitionSpeed = function() return C.focalSpeed end, setFocalTransitionSpeed = function(v) C.focalSpeed = num(v, 'setFocalTransitionSpeed') end,
    getProjectionOffset = function() return C.proj end, setProjectionOffset = function(v) C.proj = v end,
    instantTransition = function() end,
    getCollisionType = function() return C.collision end, setCollisionType = function(v) C.collision = tonumber(v) or C.collision end,
    -- OpenMW's settings defaults: a field of view of 60 degrees, a view distance of 7168 units.
    getBaseFieldOfView = function() return math.rad(60) end, getFieldOfView = function() return C.fov end, setFieldOfView = function(f) C.fov = num(f, 'setFieldOfView') end,
    getBaseViewDistance = function() return 7168 end, getViewDistance = function() return C.view end, setViewDistance = function(d) C.view = num(d, 'setViewDistance') end,
    allowCharacterDeferredRotation = function(b) C.deferred = b == true end,
    showCrosshair = function(b) C.crosshair = b ~= false end,
    -- From the eye along where the page's camera looks (the viewport's middle; a point off it
    -- by the field of view and the screen's shape).
    viewportToWorldVector = function(pos)
      local f = forward()
      local x, y = pos and pos.x or 0.5, pos and pos.y or 0.5
      local w, h = S.screen and S.screen[1] or 1920, S.screen and S.screen[2] or 1080
      local t = math.tan(C.fov / 2)
      local yaw = S.player.yaw or 0
      local right = v3(math.cos(yaw), -math.sin(yaw), 0)
      local up = v3(f.y * right.z - f.z * right.y, f.z * right.x - f.x * right.z, f.x * right.y - f.y * right.x)
      return f + right * ((x * 2 - 1) * (w / h) * t) + up * ((1 - y * 2) * t)
    end,
    worldToViewportVector = function(p)
      local e, f = eye(), forward()
      local d = p - e
      local z = d:dot(f)
      local yaw = S.player.yaw or 0
      local right = v3(math.cos(yaw), -math.sin(yaw), 0)
      local up = v3(f.y * right.z - f.z * right.y, f.z * right.x - f.x * right.z, f.x * right.y - f.y * right.x)
      local w, h = S.screen and S.screen[1] or 1920, S.screen and S.screen[2] or 1080
      local t = math.tan(C.fov / 2)
      if z <= 0 then return v3(-1, -1, d:length()) end
      local sx, sy = d:dot(right) / z / ((w / h) * t), d:dot(up) / z / t
      return v3((sx + 1) / 2 * w, (1 - sy) / 2 * h, d:length())
    end,
    getFocusRay = function() return nil end,
  }
end
-- input.KEY as OpenMW has it: SDL's scancodes.
local KEYS = { Backspace = 42, Tab = 43, Enter = 40, Escape = 41, Space = 44, Minus = 45, Equals = 46, LeftBracket = 47, RightBracket = 48,
  BackSlash = 49, Semicolon = 51, Apostrophe = 52, BackQuote = 53, Comma = 54, Period = 55, Slash = 56, CapsLock = 57,
  RightArrow = 79, LeftArrow = 80, DownArrow = 81, UpArrow = 82, Insert = 73, Home = 74, PageUp = 75, Delete = 76, End = 77, PageDown = 78,
  LeftCtrl = 224, LeftShift = 225, LeftAlt = 226, LeftSuper = 227, RightCtrl = 228, RightShift = 229, RightAlt = 230, RightSuper = 231 }
for i = 0, 25 do KEYS[string.char(65 + i)] = 4 + i end
for i = 1, 9 do KEYS['_' .. i] = 29 + i end
KEYS._0 = 39
for i = 1, 12 do KEYS['F' .. i] = 57 + i end
for i = 0, 9 do KEYS['NP_' .. i] = i == 0 and 98 or 88 + i end
-- OpenMW's input actions and triggers (components/lua/inputactions.cpp, apps/openmw/mwlua/
-- inputbindings.cpp), as the engine keeps them: an action is registered once with its type and
-- default; `bindAction` adds a callback that computes it each frame from its value so far and
-- the actions it depends on (a cycle refused); the values are worked out before the player
-- scripts' onFrame (`inputFrame`, in dependency order) and each change calls its handlers.
-- A trigger is registered once and `activateTrigger` calls its handlers. OpenMW's own
-- built-ins (input/playercontrols.lua, actionbindings.lua, smoothmovement.lua) register the
-- game's actions; until they have, the engine's names stand in (`SEED`), so a mod's settings
-- renderer that reads `input.actions.Sneak` finds it with the built-ins turned off.
local INPUT = { events = 0 }   -- what __wg_step needs of it: `frame`, `keyAction`, the key events this frame
do
local acts, trigs = {}, {}
local actOrder, actVal, actBind, actHand, trigHand = {}, {}, {}, {}, {}
local INPUT_REAL = false   -- the built-ins' actions are registered: an unknown key is an error, as in OpenMW
local SEED = {}
for _, k in ipairs({ 'Activate', 'AlwaysRun', 'AutoMove', 'Console', 'CycleSpellLeft', 'CycleSpellRight', 'CycleWeaponLeft',
  'CycleWeaponRight', 'GameMenu', 'Inventory', 'Journal', 'Jump', 'MoveBackward', 'MoveForward', 'MoveLeft', 'MoveRight',
  'QuickKeysMenu', 'QuickLoad', 'QuickMenu', 'QuickSave', 'Rest', 'Run', 'Screenshot', 'Sneak', 'ToggleHUD', 'ToggleSpell',
  'TogglePOV', 'ToggleWeapon', 'Use', 'ZoomIn', 'ZoomOut', 'TogglePostProcessorHUD' }) do
  local range = k:match('^Move') ~= nil
  acts[k] = { key = k, type = range and 2 or 0, l10n = 'OMWControls', name = k, description = '', defaultValue = range and 0 or false }
  actVal[k] = acts[k].defaultValue
  actOrder[#actOrder + 1] = k
  SEED[k] = true
end
local TYPE_NAME = { [0] = 'Boolean', [1] = 'Number', [2] = 'Range' }
local function validValue(v, t)
  if t == 0 then return type(v) == 'boolean' end
  if t == 1 then return type(v) == 'number' end
  return type(v) == 'number' and v >= 0 and v <= 1
end
-- The built-ins' registration starts the real registry: the stand-ins go.
local function inputReal()
  if INPUT_REAL then return end
  INPUT_REAL = true
  for k in pairs(SEED) do acts[k], actVal[k], actBind[k], actHand[k] = nil, nil, nil, nil end
  local kept = {}
  for _, k in ipairs(actOrder) do if acts[k] then kept[#kept + 1] = k end end
  actOrder = kept
  SEED = {}
end
local function actionKey(key, what)
  if acts[key] then return true end
  if INPUT_REAL then error('Unknown action key: "' .. tostring(key) .. '"', 3) end
  once('input:unknown:' .. tostring(key), 'skip', what .. ': no action "' .. tostring(key) .. '" is registered (OpenMW\'s input built-ins are off)')
  return false
end
-- Whether `to` depends on `from` (through the bindings' dependencies): a cycle to refuse.
local function dependsOn(to, from, seen)
  if to == from then return true end
  seen = seen or {}
  if seen[to] then return false end
  seen[to] = true
  for _, b in ipairs(actBind[to] or {}) do for _, d in ipairs(b.deps) do if dependsOn(d, from, seen) then return true end end end
  return false
end
-- Each frame, before the player scripts' onFrame: every action's value from its bindings, an
-- action after the ones it depends on; a changed value calls its handlers.
local function inputFrame(dt)
  local done, left = {}, {}
  for _, k in ipairs(actOrder) do if acts[k] then left[#left + 1] = k end end
  while #left > 0 do
    local rest, progressed = {}, false
    for _, k in ipairs(left) do
      local ready = true
      for _, b in ipairs(actBind[k] or {}) do for _, d in ipairs(b.deps) do if not done[d] then ready = false end end end
      if ready then
        progressed = true
        done[k] = true
        local info, v = acts[k], actVal[k]
        for _, b in ipairs(actBind[k] or {}) do
          if not b.owner.dead then
            local args = {}
            for i, d in ipairs(b.deps) do args[i] = actVal[d] end
            local res = { call(b.owner, b.fn, dt, v, unpack(args, 1, #b.deps)) }
            if res[1] then v = res[2] end
          end
        end
        if not validValue(v, info.type) then
          once('input:bad:' .. k, 'error', 'Invalid value of action "' .. k .. '": ' .. tostring(v))
        elseif v ~= actVal[k] then
          actVal[k] = v
          for _, h in ipairs(actHand[k] or {}) do if not h.owner.dead then call(h.owner, h.fn, v) end end
        end
      else rest[#rest + 1] = k end
    end
    if not progressed then break end
    left = rest
  end
end
-- input.ACTION: the engine's action ids (apps/openmw/mwinput/actions.hpp), and the key OpenMW
-- binds each to by default (bindingsmanager.cpp `defaultKeyBindings`). The person's own
-- bindings (input_v3.xml) are not read: the defaults are what `isActionPressed` and
-- onInputAction go by. Use (left mouse button) and Inventory (right) are the mouse's, which the
-- Preview does not pass on.
local ACTION = { GameMenu = 0, Screenshot = 2, Inventory = 3, Console = 4, MoveLeft = 5, MoveRight = 6, MoveForward = 7, MoveBackward = 8,
  Activate = 9, Use = 10, Jump = 11, AutoMove = 12, Rest = 13, Journal = 14, Run = 17, CycleSpellLeft = 18, CycleSpellRight = 19,
  CycleWeaponLeft = 20, CycleWeaponRight = 21, AlwaysRun = 23, Sneak = 24, QuickSave = 25, QuickLoad = 26, QuickMenu = 27,
  ToggleWeapon = 28, ToggleSpell = 29, TogglePOV = 30, QuickKeysMenu = 41, ToggleHUD = 42, ToggleDebug = 43, ZoomIn = 48, ZoomOut = 49,
  TogglePostProcessorHUD = 50 }
for i = 1, 10 do ACTION['QuickKey' .. i] = 30 + i end
local ACTION_KEY = { [9] = KEYS.Space, [8] = KEYS.S, [7] = KEYS.W, [5] = KEYS.A, [6] = KEYS.D, [28] = KEYS.F, [29] = KEYS.R,
  [18] = KEYS.Minus, [19] = KEYS.Equals, [20] = KEYS.LeftBracket, [21] = KEYS.RightBracket, [41] = KEYS.F1, [4] = KEYS.BackQuote,
  [17] = KEYS.LeftShift, [24] = KEYS.LeftCtrl, [12] = KEYS.Q, [11] = KEYS.E, [14] = KEYS.J, [13] = KEYS.T, [0] = KEYS.Escape,
  [30] = KEYS.Tab, [40] = KEYS._0, [2] = KEYS.F12, [42] = KEYS.F11, [43] = KEYS.F10, [23] = KEYS.CapsLock, [25] = KEYS.F5,
  [26] = KEYS.F9, [50] = KEYS.F2 }
for i = 1, 9 do ACTION_KEY[30 + i] = KEYS['_' .. i] end
local KEY_ACTION = {}
for a, k in pairs(ACTION_KEY) do KEY_ACTION[k] = a end
-- SDL's names for the scancodes (SDL_GetScancodeName), for getKeyName.
local KEY_NAME = { [42] = 'Backspace', [43] = 'Tab', [40] = 'Return', [41] = 'Escape', [44] = 'Space', [45] = '-', [46] = '=', [47] = '[', [48] = ']',
  [49] = '\\', [51] = ';', [52] = "'", [53] = '`', [54] = ',', [55] = '.', [56] = '/', [57] = 'CapsLock', [79] = 'Right', [80] = 'Left',
  [81] = 'Down', [82] = 'Up', [73] = 'Insert', [74] = 'Home', [75] = 'PageUp', [76] = 'Delete', [77] = 'End', [78] = 'PageDown',
  [224] = 'Left Ctrl', [225] = 'Left Shift', [226] = 'Left Alt', [227] = 'Left GUI', [228] = 'Right Ctrl', [229] = 'Right Shift',
  [230] = 'Right Alt', [231] = 'Right GUI' }
for i = 0, 25 do KEY_NAME[4 + i] = string.char(65 + i) end
for i = 1, 9 do KEY_NAME[29 + i] = tostring(i) end
KEY_NAME[39] = '0'
for i = 1, 12 do KEY_NAME[57 + i] = 'F' .. i end
for i = 1, 9 do KEY_NAME[88 + i] = 'Keypad ' .. i end
KEY_NAME[98] = 'Keypad 0'
packages['openmw.input'] = function(inst)
  local any = setmetatable({}, { __index = function(_, k) return k end })
  local down = function(c) return S.keysDown[c] == true end
  local function value(key, t, what)
    if not actionKey(key, what) then return t == 0 and false or 0 end
    local info = acts[key]
    if info.type ~= t then error('Attempt to get value of type "' .. TYPE_NAME[t] .. '" from action "' .. key .. '" with type "' .. TYPE_NAME[info.type] .. '"', 3) end
    return actVal[key]
  end
  return { isKeyPressed = down,
    isActionPressed = function(id) local k = ACTION_KEY[tonumber(id) or -1] return k ~= nil and down(k) end,
    getBooleanActionValue = function(k) return value(k, 0, 'getBooleanActionValue') end,
    getNumberActionValue = function(k) return value(k, 1, 'getNumberActionValue') end,
    getRangeActionValue = function(k) return value(k, 2, 'getRangeActionValue') end,
    isShiftPressed = function() return down(225) or down(229) end, isCtrlPressed = function() return down(224) or down(228) end,
    isAltPressed = function() return down(226) or down(230) end, isSuperPressed = function() return down(227) or down(231) end,
    getKeyName = function(c) return KEY_NAME[tonumber(c) or -1] or '' end,
    KEY = setmetatable(KEYS, { __index = function(_, k) return k end }), ACTION = ACTION, CONTROLLER_BUTTON = any,
    CONTROLLER_AXIS = { LeftX = 0, LeftY = 1, RightX = 2, RightY = 3, TriggerLeft = 4, TriggerRight = 5, LookUpDown = 50, LookLeftRight = 51, MoveForwardBackward = 52, MoveLeftRight = 53 },
    actions = acts, triggers = trigs,
    registerAction = function(o)
      if type(o) ~= 'table' or type(o.key) ~= 'string' then error('registerAction: a table with a key', 2) end
      if inst.path and inst.path:lower():match('^scripts/omw/') then inputReal() end
      if acts[o.key] and not SEED[o.key] then error('Action key "' .. o.key .. '" is already in use', 2) end
      if o.key == '' then error("Action key can't be an empty string", 2) end
      if not o.l10n or o.l10n == '' then error("Localization context can't be empty", 2) end
      local t = tonumber(o.type) or 0
      if not validValue(o.defaultValue, t) then error('Invalid value: "' .. tostring(o.defaultValue) .. '" for action "' .. o.key .. '"', 2) end
      SEED[o.key] = nil
      if not acts[o.key] then actOrder[#actOrder + 1] = o.key end
      acts[o.key] = { key = o.key, type = t, l10n = o.l10n, name = o.name or '', description = o.description or '', defaultValue = o.defaultValue }
      actVal[o.key] = o.defaultValue
    end,
    bindAction = function(key, cb, deps)
      if not actionKey(key, 'bindAction') then return end
      local list = {}
      for i, d in ipairs(deps or {}) do
        if type(d) ~= 'string' then error('The dependencies argument must be a list of Action keys', 2) end
        if not acts[d] then error('Unknown action key: "' .. d .. '"', 2) end
        list[i] = d
      end
      for _, d in ipairs(list) do if dependsOn(d, key) then error('Cyclic action binding', 2) end end
      actBind[key] = actBind[key] or {}
      table.insert(actBind[key], { fn = type(cb) == 'table' and cb.fn or cb, deps = list, owner = current or inst })
    end,
    registerActionHandler = function(key, cb)
      if not actionKey(key, 'registerActionHandler') then return end
      actHand[key] = actHand[key] or {}
      table.insert(actHand[key], { fn = type(cb) == 'table' and cb.fn or cb, owner = current or inst })
    end,
    registerTrigger = function(o)
      if type(o) ~= 'table' or type(o.key) ~= 'string' then error('registerTrigger: a table with a key', 2) end
      if trigs[o.key] then error('Trigger key "' .. o.key .. '" is already in use', 2) end
      if o.key == '' then error("Trigger key can't be an empty string", 2) end
      if not o.l10n or o.l10n == '' then error("Localization context can't be empty", 2) end
      trigs[o.key] = { key = o.key, l10n = o.l10n, name = o.name or '', description = o.description or '' }
    end,
    registerTriggerHandler = function(key, cb)
      if not trigs[key] then error('Unknown trigger key "' .. tostring(key) .. '"', 2) end
      trigHand[key] = trigHand[key] or {}
      table.insert(trigHand[key], { fn = type(cb) == 'table' and cb.fn or cb, owner = current or inst })
    end,
    activateTrigger = function(key)
      if not trigs[key] then error('Unknown trigger key "' .. tostring(key) .. '"', 2) end
      for _, h in ipairs(trigHand[key] or {}) do if not h.owner.dead then call(h.owner, h.fn) end end
    end,
    -- No pointer lock and no game controller in the Preview: the mouse's buttons and movement
    -- and a controller's buttons and axes read as untouched.
    getMouseMoveX = function() return 0 end, getMouseMoveY = function() return 0 end,
    isIdle = function()
      if INPUT.events > 0 then return false end
      for _ in pairs(S.keysDown) do return false end
      return true
    end,
    isMouseButtonPressed = function() return false end, isControllerButtonPressed = function() return false end, getAxisValue = function() return 0 end,
    _isGamepadCursorActive = function() return false end, _isControllerMenusEnabled = function() return false end,
    _setGamepadCursorActive = function() once('input:gamepad', 'skip', 'input: no game controller in the preview') end,
    ACTION_TYPE = { Boolean = 0, Number = 1, Range = 2 },
    CONTROL_SWITCH = { Controls = 'playercontrols', Fighting = 'playerfighting', Jumping = 'playerjumping', Looking = 'playerlooking',
      Magic = 'playermagic', ViewMode = 'playerviewswitch', VanityMode = 'vanitymode' },
    getControlSwitch = function(k) return types.Player.getControlSwitch(nil, k) end,
    setControlSwitch = function(k, v) types.Player.setControlSwitch(nil, k, v) end }
end
INPUT.frame, INPUT.keyAction = inputFrame, KEY_ACTION
end
-- The built-in interfaces mods lean on, when OpenMW's built-ins are turned off (or the
-- resources folder has not got their scripts): answered by a stand-in whose every function does
-- nothing, so a mod that calls `I.Controls.overrideMovementControls(true)` goes on.
-- Each only in the scripts OpenMW gives it to (builtin.omwscripts): the player's controls and
-- camera to the player, Projectiles to global scripts. Answering everywhere misled mods that
-- test for one to learn where they run (TakeCover's `if I.Controls or I.AI` in a global script).
local STAND_IN = { Controls = 'player', Camera = 'player', GamepadControls = 'player', Projectiles = 'global' }
local function standIn(name) return setmetatable({ version = 0 }, { __index = function(_, k) once('iface:' .. name .. '.' .. tostring(k), 'skip', 'I.' .. name .. '.' .. tostring(k) .. ' is not run in the preview') return function() end end }) end
-- The menu's Settings interface, for the mods' MENU scripts (run once at the start, `__wg_start`):
-- `registerGroup` stores each setting's default where OpenMW's does (`settings/common.lua`:
-- the group's section, when it holds no value yet) - in the player's storage and, so a global
-- script that reads its own group finds it too, the global one. Pages and renderers draw the
-- game's settings menu, which the preview has not got.
local function menuSettings()
  return {
    version = 1,
    registerPage = function() end, registerRenderer = function() end, updateRendererArgument = function() end,
    registerGroup = function(o)
      if type(o) ~= 'table' or type(o.key) ~= 'string' then return end
      for _, sec in ipairs({ section('p:' .. o.key), section('g:' .. o.key) }) do
        for _, st in ipairs(o.settings or {}) do
          if type(st) == 'table' and st.key ~= nil and st.default ~= nil and sec:get(st.key) == nil then sec:set(st.key, st.default) end
        end
      end
    end,
  }
end
packages['openmw.interfaces'] = function(inst)
  return setmetatable({}, { __index = function(_, name)
    if inst.ctx == 'menu' and name == 'Settings' then return menuSettings() end
    local v
    if inst.ctx == 'global' then v = ifaceGlobal[name]
    else local l = ifaceLocal[inst.key] v = l and l[name] or nil end
    if v == nil and STAND_IN[name] == inst.ctx then
      v = standIn(name)
      -- Its table of projectile types, as `mechanics/projectiles.lua` has it (OpenMW's
      -- spellcasting script reads `I.Projectiles.TYPES.Magic`).
      if name == 'Projectiles' then rawset(v, 'TYPES', { Magic = 'Magic', Weapon = 'Weapon' }) end
    end
    return v
  end })
end
local function knownPackage(name) return packages[name] ~= nil end

--------------------------------------------------------------------- the sandbox
local BASE = { 'assert', 'error', 'getmetatable', 'ipairs', 'next', 'pairs', 'pcall', 'rawequal', 'rawget', 'rawset', 'select',
  'setmetatable', 'tonumber', 'tostring', 'type', 'xpcall', 'coroutine', 'string', 'table', 'math', 'bit', 'unpack' }
local function loadIn(text, name, env)
  local f, err
  -- A script file is Lua source, as OpenMW reads it: a precompiled one is refused (`textOnly`).
  if not textOnly(text) then return nil, name .. ': only Lua source is loaded: precompiled chunks are refused' end
  if setfenv and loadstring then
    f, err = loadstring(text, name)
    if f then setfenv(f, env) end
  else
    f, err = load(text, name, 't', env)
  end
  return f, err
end
local scriptMetas = setmetatable({}, { __mode = 'k' })   -- the metatables scripts gave (`sandbox`)
-- Wraithguard (Static 2026-11-23): OpenMW gives scripts its standard libraries read-only
-- (components/lua/luastate.cpp, `makeReadOnly`): a script that writes `table.size = ...`, as a
-- library meant for MWSE does when MWSE is not there (FluadHTN's TableExt), stops with an error in
-- the game - and ran on in the Preview, which gave each script a copy it could change. The same
-- here: a library is read through, and a write is the error OpenMW's gives. `pairs`, `ipairs`,
-- `next` and `#` read the library under it, as OpenMW's own do. MWSE mods keep theirs writable.
-- Rubic0n's table helpers, as FluadHTN's OpenMW build uses them (`tableExt` in the start).
local TABLE_EXT = false
local TABLE_EXT_FNS = {
  size = function(t) local n = 0 for _ in next, t do n = n + 1 end return n end,
  new = function() return {} end,
  isempty = function(t) return next(t) == nil end,
  removevalue = function(t, v) for i = 1, #t do if t[i] == v then table.remove(t, i) return true end end return false end,
}
local roBacking = setmetatable({}, { __mode = 'k' })
local function readOnly(t, name)
  local p = setmetatable({}, {
    __index = t,
    __newindex = function(_, k) error("attempt to index a userdata value (" .. name .. " is read-only: '" .. tostring(k) .. "' cannot be set)", 2) end,
    __len = function() return #t end,
    __pairs = function() return next, t, nil end,
    __metatable = false,
  })
  roBacking[p] = t
  return p
end
local function underRO(t) return roBacking[t] or t end
local function sandbox(inst)
  local env = {}
  for _, n in ipairs(BASE) do env[n] = G[n] end
  env.unpack = unpack
  -- The libraries are the script's own copies, as `table` is below: what one script does to
  -- `string.format` stays its own (the real tables are the host's, and the scripts' only way to
  -- them, `getmetatable('')`, is answered with a table of the copy).
  local function copy(t) local c = {} for k, v in pairs(t) do c[k] = v end return c end
  env.string, env.math = copy(string), copy(math)
  if bit then env.bit = copy(bit) end
  local stringMeta = { __index = env.string }
  -- The host's metatables (objects, vectors, transforms, colours, inventories, the UI's
  -- content and elements) are not the scripts' to read or replace, as if each had
  -- `__metatable = false`: they are shared, and one script could change how every other
  -- script's objects behave (the audit of 2026-11-23, finding 5). A script's own metatables -
  -- those it gave with `setmetatable` - work as Lua's do.
  env.getmetatable = function(x)
    if type(x) == 'string' then return stringMeta end
    local mt = getmetatable(x)
    if mt == nil or scriptMetas[mt] then return mt end
    if type(mt) == 'table' and rawget(mt, '__metatable') ~= nil then return rawget(mt, '__metatable') end
    return false
  end
  env.setmetatable = function(t, mt)
    if type(t) ~= 'table' then error("bad argument #1 to 'setmetatable' (table expected, got " .. type(t) .. ')', 2) end
    local cur = getmetatable(t)
    if cur ~= nil and not scriptMetas[cur] then error('cannot change a protected metatable', 2) end
    if mt ~= nil then
      if type(mt) ~= 'table' then error("bad argument #2 to 'setmetatable' (nil or table expected)", 2) end
      scriptMetas[mt] = true
    end
    return setmetatable(t, mt)
  end
  -- `rawset` past a write the host guards (code audit 2026-12-27): an object handle, a box, a
  -- read-only library - each with its own `__newindex` - is shared by every script, and a raw
  -- write there changed it for all of them (`rawset(obj, '__key', ...)`, a library's function
  -- put in under the read-only proxy). Those are refused, with the error a guarded write gives;
  -- a script's own tables, and the host's plain ones (a decoded JSON array), are as Lua's.
  env.rawset = function(t, k, v)
    if roBacking[t] then error('cannot rawset a protected table', 2) end
    local mt = getmetatable(t)
    if type(mt) == 'table' and not scriptMetas[mt] and rawget(mt, '__newindex') ~= nil then error('cannot rawset a protected table', 2) end
    return rawset(t, k, v)
  end
  -- The guard's error is not the script's to catch: once it has been raised, every pcall,
  -- xpcall and coroutine resume raises it again on the way out, so no loop can swallow it.
  local rawpcall, rawxpcall = G.pcall, G.xpcall
  env.pcall = function(f, ...) local r = pack(rawpcall(f, ...)) if timedOut then error(TIMEOUT, 0) end return unpack(r, 1, r.n) end
  env.xpcall = function(f, h, ...) local r = pack(rawxpcall(f, h, ...)) if timedOut then error(TIMEOUT, 0) end return unpack(r, 1, r.n) end
  do
    local co, create, resume = copy(coroutine), coroutine.create, coroutine.resume
    co.create = function(f) local c = create(f) arm(c) return c end
    co.resume = function(c, ...) local r = pack(resume(c, ...)) if timedOut then error(TIMEOUT, 0) end return unpack(r, 1, r.n) end
    co.wrap = function(f)
      local c = co.create(f)
      return function(...)
        local r = pack(resume(c, ...))
        if timedOut then error(TIMEOUT, 0) end
        if not r[1] then error(r[2], 0) end
        return unpack(r, 2, r.n)
      end
    end
    env.coroutine = co
  end
  -- Lua 5.2's table.unpack and table.pack, as OpenMW's LuaJIT has them (fresh-loot calls
  -- table.unpack): the scripts' own table, so one script's change stays its own.
  local tbl = {} for k, v in pairs(table) do tbl[k] = v end
  tbl.unpack = tbl.unpack or unpack
  tbl.pack = tbl.pack or function(...) return { n = select('#', ...), ... } end
  -- Tools → HTN AI's run on FluadHTN (Static 2026-11-23): Rubic0n's table functions the OpenMW
  -- build of FluadHTN calls, when the page asks for them (`tableExt`) and the engine lacks them.
  -- Written here from what they do; none of Rubic0n's code.
  if TABLE_EXT then for k, f in pairs(TABLE_EXT_FNS) do if tbl[k] == nil then tbl[k] = f end end end
  env.table = tbl
  env.print = function(...) local t = {} for i = 1, select('#', ...) do t[i] = tostring((select(i, ...))) end log('print', inst.path, table.concat(t, ' ')) end
  env.os = { time = os.time, date = os.date, clock = os.clock, difftime = os.difftime }
  -- OpenMW's own (`luastate.cpp`): the libraries read-only, `os` only date, difftime and time.
  if inst.ctx ~= 'mwse' then
    env.os = readOnly({ time = os.time, date = os.date, difftime = os.difftime }, 'os')
    for _, n in ipairs({ 'string', 'table', 'math', 'coroutine' }) do env[n] = readOnly(env[n], n) end
    stringMeta.__index = env.string   -- `getmetatable('').__index` is the read-only one too
    local rawPairs, rawIpairs, rawNext = G.pairs, G.ipairs, G.next
    env.pairs = function(t) return rawPairs(underRO(t)) end
    env.ipairs = function(t) return rawIpairs(underRO(t)) end
    env.next = function(t, k) return rawNext(underRO(t), k) end
  end
  env._G = env
  local loaded = {}
  env.require = function(name)
    if loaded[name] ~= nil then return loaded[name] end
    local v
    if packages[name] then v = api_package(name, packages[name](inst), inst)
    else
      local file = string.lower(name:gsub('%.', '/'))
      local text = sources[file .. '.lua'] or sources[file .. '/init.lua']
      if not text then
        if API and API.packages[name] then
          -- A documented package this prelude does not make: every call it documents, typed.
          once('pkg:' .. name, 'skip', name .. ' is not run in the preview')
          v = api_package(name, {}, inst)
        elseif name:match('^openmw%.') then
          once('pkg:' .. name, 'skip', name .. ' is not run in the preview')
          -- Anything asked of it answers: a call does nothing, an enum's value is its name.
          local function stub() return setmetatable({}, { __call = function() return nil end, __index = function(t, k) local x = stub() rawset(t, k, x) return x end, __tostring = function() return name end }) end
          v = stub()
        else
          error('module ' .. name .. ' not found', 2)
        end
      else
        local f, err = loadIn(text, '@' .. file .. '.lua', env)
        if not f then error(err, 2) end
        v = f(name)
        if v == nil then v = true end
      end
    end
    loaded[name] = v
    return v
  end
  return env
end

local function instantiate(path, key, ctx, initData)
  local text = sources[string.lower((path:gsub('\\', '/')))]
  if not text then log('warn', path, 'not in the data folders') return nil end
  local inst = { path = path, key = key, ctx = ctx, handlers = {}, events = {} }
  inst.env = sandbox(inst)
  local f, err = loadIn(text, '@' .. path, inst.env)
  if not f then log('error', path, err) return nil end
  local ok, ret = call(inst, f)
  if not ok then return nil end
  if type(ret) ~= 'table' then ret = {} end
  inst.handlers = ret.engineHandlers or {}
  inst.events = ret.eventHandlers or {}
  if ret.interfaceName and ret.interface then
    if ctx == 'global' then ifaceGlobal[ret.interfaceName] = ret.interface
    else ifaceLocal[key] = ifaceLocal[key] or {} ifaceLocal[key][ret.interfaceName] = ret.interface end
  end
  scripts[#scripts + 1] = inst
  if key then byKey[key] = byKey[key] or {} table.insert(byKey[key], inst) end
  call(inst, inst.handlers.onInit, initData)
  -- The player's scripts too: OpenMW makes them active when the player is put in the world
  -- (OpenMW's camera.lua sets its mode up there).
  if key then call(inst, inst.handlers.onActive) end
  return inst
end
addScript = function(path, key, d) if instantiate(path, key, key == 'player' and 'player' or 'local', d) then log('do', current and current.path, 'addScript ' .. path) end end
hasScript = function(path, key) for _, i in ipairs(byKey[key] or {}) do if not i.dead and string.lower(i.path) == string.lower(path) then return true end end return false end
removeScript = function(path, key) for _, i in ipairs(byKey[key] or {}) do if string.lower(i.path) == string.lower(path) then i.dead = true end end end

-- A scripted type's flag (`.omwscripts`): the scripts an object of that record type gets.
local FLAG = { NPC_ = 'NPC', CREA = 'CREATURE', ACTI = 'ACTIVATOR', ARMO = 'ARMOR', BOOK = 'BOOK', CLOT = 'CLOTHING', CONT = 'CONTAINER', DOOR = 'DOOR',
  INGR = 'INGREDIENT', LIGH = 'LIGHT', MISC = 'MISC_ITEM', ALCH = 'POTION', WEAP = 'WEAPON', APPA = 'APPARATUS', LOCK = 'LOCKPICK', PROB = 'PROBE', REPA = 'REPAIR' }
local function has(flags, f) for _, x in ipairs(flags) do if x == f then return true end end return false end
local function attach(key)
  local d = S.objects[key]
  local flag = d and FLAG[d.tag or '']
  if not flag or d.attached then return end
  d.attached = true
  for _, r in ipairs(registered) do if has(r.flags, flag) then instantiate(r.path, key, 'local') end end
end
local function detach(key)
  for _, i in ipairs(byKey[key] or {}) do if not i.dead then call(i, i.handlers.onInactive) i.dead = true end end
  byKey[key] = nil
  ifaceLocal[key] = nil
end
activate = function(key, by)
  local o, a = handle(key), handle(by or 'player')
  for _, i in ipairs(byKey[key] or {}) do if not i.dead then call(i, i.handlers.onActivated, a) end end
  -- The global scripts' onActivate; OpenMW's activationhandlers.lua runs the standard action.
  local handled = false
  for _, i in ipairs(scripts) do if i.ctx == 'global' and not i.dead and i.handlers.onActivate then handled = true call(i, i.handlers.onActivate, o, a) end end
  if not handled then emit({ k = 'activate', key = key, by = by }) end
end

------------------------------------------------------------- MWSE mods (Static 2026-11-23)
-- Morrowind Script Extender mods: `MWSE/mods/**/main.lua` (and the older `MWSE/lua/*/main.lua`),
-- each run once at the start in the same sandbox as OpenMW's scripts, with what the Preview has
-- to give them: their events (`initialized`, `loaded`, `cellChanged`, `simulate`, `enterFrame`,
-- `activate`), `mwse.log`, timers, `mwse.loadConfig`/`saveConfig` (kept for this run only),
-- `json`, and the core `tes3` calls on the Preview's scene (the player and the objects drawn,
-- the cell, messages, sounds, globals, moving a reference). Everything else MWSE has answers
-- "not run in the preview" once and returns nothing: the Preview is not Morrowind.exe, and an
-- MWSE mod's reach into the game's memory has nothing here to reach.
local mwse_on = {}          -- the mods that started (instances, ctx 'mwse')
local mwse_ev = {}          -- event name -> { {fn, inst, priority, filter} }
local mwse_timers = {}
local mwse_config = {}      -- mwse.saveConfig, by name, as JSON (this run only)
local mwse_jsonfiles = {}   -- json.savefile, by name, as JSON (this run only)
local mwse_cell             -- the cell the last cellChanged was for (its id)
local mwse_num, mwse_n = {}, 0
local function mwse_stub(name)
  return setmetatable({}, {
    __call = function() once('mwse:' .. name, 'skip', name .. ' is not run in the preview') return nil end,
    __index = function(t, k) local x = mwse_stub(name .. '.' .. tostring(k)) rawset(t, k, x) return x end,
    __tostring = function() return name end,
  })
end
-- A table of what is here, the rest of MWSE's names answering as stubs.
-- A table of what is here, with the rest of what MWSE documents for its type (`MWSE_API`: every
-- call there, typed, said once); a type MWSE does not document answers stubs for any name.
local function mwse_partial(name, t)
  if MWSE_API and MWSE_API.types[name] then return api_fill(t, name, name, true, nil, MWSE_API) end
  return setmetatable(t, { __index = function(tt, k) local x = mwse_stub(name .. '.' .. tostring(k)) rawset(tt, k, x) return x end })
end
-- tes3's enumerations (`tes3.objectType.npc`...): a number each, the same one every time asked.
local function mwse_enum(name)
  -- MWSE's own constants (`tes3.objectType.npc` is the game's 'NPC_' tag as a number).
  local known = MWSE_API and MWSE_API.enums and MWSE_API.enums[name]
  if known then local t = {} for k, v in pairs(known) do t[k] = v end return t end
  return setmetatable({}, { __index = function(t, k)
    local key = name .. '.' .. tostring(k)
    if not mwse_num[key] then mwse_n = mwse_n + 1 mwse_num[key] = mwse_n end
    rawset(t, k, mwse_num[key]) return mwse_num[key]
  end })
end
-- MWSE's objects, inventories, mobiles and cells over the scene (TODO's Lua API, 2026-12-19).
-- `MW`: one table, so the prelude's locals stay under Lua's 200.
local MW = { refs = nil, combat = {}, made = 0 }
local function mwse_cellOf(c)
  if not c then return nil end
  local ext = c.ext ~= false
  local key = ext and ('#' .. (c.gx or 0) .. ',' .. (c.gy or 0)) or string.lower(c.name or '')
  local cell = { id = ext and (c.name ~= '' and c.name or 'Wilderness') or (c.name or ''), name = c.name or '', isInterior = not ext,
    isOrBehavesAsExterior = ext, gridX = c.gx or 0, gridY = c.gy or 0, region = (c.region and c.region ~= '') and MW.object(c.region) or nil }
  -- The cell's references (its placed objects that are there), of an object type or a list of
  -- them when one is given, as MWSE's `cell:iterateReferences(filter)`.
  cell.iterateReferences = function(_, filter)
    local want
    if type(filter) == 'number' then want = { [filter] = true } elseif type(filter) == 'table' then want = {} for _, f in ipairs(filter) do want[f] = true end end
    local keys = {}
    for k, d in pairs(S.objects) do
      local dc = d.cell
      if dc and not d.gone and ((ext and dc.ext ~= false and dc.gx == c.gx and dc.gy == c.gy) or (not ext and dc.ext == false and string.lower(dc.name or '') == key)) then
        if not want or want[MW.tagNum(d.tag or '')] then keys[#keys + 1] = k end
      end
    end
    table.sort(keys)
    local i = 0
    return function() i = i + 1 local k = keys[i] if k then return MW.ref(k) end end
  end
  return mwse_partial('tes3cell', cell)
end
do
  -- A record's tag as MWSE's `objectType` (the four letters as a little-endian number).
  function MW.tagNum(t) local n = 0 for i = #t, 1, -1 do n = n * 256 + string.byte(t, i) end return n end
  local CLASS = { NPC_ = 'tes3npc', CREA = 'tes3creature', WEAP = 'tes3weapon', ARMO = 'tes3armor', CLOT = 'tes3clothing', MISC = 'tes3misc',
    BOOK = 'tes3book', ALCH = 'tes3alchemy', INGR = 'tes3ingredient', LIGH = 'tes3light', APPA = 'tes3apparatus', LOCK = 'tes3lockpick',
    PROB = 'tes3probe', REPA = 'tes3repairTool', CONT = 'tes3container', DOOR = 'tes3door', ACTI = 'tes3activator', STAT = 'tes3static',
    BODY = 'tes3bodyPart', LEVC = 'tes3leveledCreature', LEVI = 'tes3leveledItem', SPEL = 'tes3spell', ENCH = 'tes3enchantment',
    CLAS = 'tes3class', FACT = 'tes3faction', RACE = 'tes3race', BSGN = 'tes3birthsign', SOUN = 'tes3sound', REGN = 'tes3region',
    SCPT = 'tes3script', GLOB = 'tes3globalVariable' }
  local function strip(p, dir) if type(p) ~= 'string' or p == '' then return p end return (p:gsub('^' .. dir .. '/', '')) end
  -- MWSE's names for what OpenMW's records call otherwise; links to other objects are objects.
  local LINKS = { race = 'race', class = 'class', faction = 'primaryFaction', enchantment = 'enchant', leveledList = false }
  local cache = {}
  -- Any object of the load order by id (`luarec`), as MWSE's tes3.getObject gives it: the
  -- record's fields, MWSE's names for them, its `objectType`, and its links as objects.
  function MW.object(id)
    if type(id) == 'table' then return id end
    if type(id) ~= 'string' or id == '' then return nil end
    local lid = string.lower(id)
    local c = cache[lid]
    if c ~= nil then return c or nil end
    local r = hostRecord('', lid)
    if not r then cache[lid] = false return nil end
    local tag = r.recordType or ''
    local o = {}
    for k, v in pairs(r) do o[k] = v end
    o.id, o.objectType = r.id or lid, MW.tagNum(tag)
    o.mesh, o.icon = strip(r.model, 'meshes'), strip(r.icon, 'icons')
    o.script = r.mwscript and mwse_partial('tes3script', { id = r.mwscript }) or nil
    o.mwscript, o.model = nil, nil
    if tag == 'NPC_' then o.female = r.isMale == false o.disposition = r.baseDisposition o.barterGold = r.baseGold o.factionRank = r.primaryFactionRank end
    if tag == 'CREA' then o.soul = r.soulValue o.barterGold = r.baseGold end
    if tag == 'CONT' then o.capacity = r.weight o.organic = r.isOrganic o.respawns = r.isRespawning end
    if tag == 'LEVC' or tag == 'LEVI' then
      o.chanceForNothing = floor((tonumber(r.chanceNone) or 0) * 100 + 0.5)
      o.list = {}
      for i, e in ipairs(r.creatures or r.items or {}) do
        o.list[i] = { levelRequired = e.level, object = setmetatable({}, { __index = function(_, k) local x = MW.object(e.id) return x and x[k] end }) }
      end
      o.count = #o.list
    end
    if tag == 'SOUN' then o.filename = strip(r.fileName, 'sound') o.volume = floor((tonumber(r.volume) or 0) * 255 + 0.5) end
    local links = {}
    for mw, f in pairs(LINKS) do if f and type(r[f]) == 'string' then links[mw] = r[f] o[mw] = nil end end
    if tag ~= 'NPC_' then links.faction = nil end
    local obj = setmetatable(o, { __index = function(_, k) local l = links[k] if l then return MW.object(l) end end })
    obj = mwse_partial(CLASS[tag] or 'tes3object', obj)
    cache[lid] = obj
    return obj
  end
  -- What a reference carries (the scene's inventory: the record's, as the page keeps it, and what
  -- scripts gave or took), as MWSE's tes3inventory: stacks of {object, count}.
  local Inv = {}
  Inv.__index = Inv
  function Inv:contains(item) return self:count(item) > 0 end
  function Inv:count(item) local a = S.actors[self.__key] local id = string.lower(type(item) == 'table' and item.id or tostring(item or '')) return a and a.items and a.items[id] or 0 end
  function Inv:findItemStack(item) local n = self:count(item) if n == 0 then return nil end return { object = MW.object(type(item) == 'table' and item.id or item), count = n } end
  function MW.inventory(key)
    local a = S.actors[key]
    local inv = setmetatable({ __key = key }, Inv)
    local ids = {}
    for id, n in pairs(a and a.items or {}) do if n ~= 0 then ids[#ids + 1] = id end end
    table.sort(ids)
    for i, id in ipairs(ids) do
      local stack = { count = a.items[id] }
      stack.object = MW.object(id) or { id = id, name = id }
      inv[i] = stack
    end
    return inv
  end
  -- Items given or taken (tes3.addItem, removeItem), as OpenMW's moveInto does: the page's count too.
  function MW.give(key, item, n)
    local id = string.lower(type(item) == 'table' and item.id or tostring(item or ''))
    if id == '' or n == 0 then return 0 end
    local a = S.actors[key] or { hp = 100, mp = 100, fp = 100, max = { 100, 100, 100 }, items = {} }
    S.actors[key] = a
    a.items = a.items or {}
    local had = a.items[id] or 0
    if n < 0 then n = -math.min(had, -n) end
    if n == 0 then return 0 end
    a.items[id] = had + n
    if a.items[id] == 0 then a.items[id] = nil end
    emit({ k = 'inv', key = key, id = id, n = n })
    return math.abs(n)
  end
  -- A statistic (tes3statistic): base, current and normalized; a change goes to the page where it
  -- has it (health, magicka, fatigue).
  local DYN = { health = 1, magicka = 2, fatigue = 3 }
  local ATTR = { 'strength', 'intelligence', 'willpower', 'agility', 'speed', 'endurance', 'personality', 'luck' }
  -- MWSE's skill names, in the game's order (tes3.skill).
  local SKILL = { 'block', 'armorer', 'mediumArmor', 'heavyArmor', 'bluntWeapon', 'longBlade', 'axe', 'spear', 'athletics', 'enchant',
    'destruction', 'alteration', 'illusion', 'conjuration', 'mysticism', 'restoration', 'alchemy', 'unarmored', 'security', 'sneak',
    'acrobatics', 'lightArmor', 'shortBlade', 'marksman', 'mercantile', 'speechcraft', 'handToHand' }
  MW.ATTR, MW.SKILL = ATTR, SKILL
  function MW.stat(key, name)
    local a = S.actors[key] or { hp = 100, mp = 100, fp = 100, max = { 100, 100, 100 }, items = {} }
    S.actors[key] = a
    local i = DYN[name]
    local function get(f)
      if i then
        local cur = ({ a.hp, a.mp, a.fp })[i] or 0
        local base = (a.max or {})[i] or cur
        if f == 'current' then return cur elseif f == 'base' then return base elseif f == 'normalized' then return base > 0 and cur / base or 0 end
        return nil
      end
      a.stats = a.stats or {}
      local s = a.stats[name]
      local def = (name == 'level') and 1 or (DYN[name] and 100) or ((function() for _, n in ipairs(ATTR) do if n == name then return 50 end end return 30 end)())
      if f == 'current' then return s and s.current or def elseif f == 'base' then return s and s.base or def elseif f == 'normalized' then local b = s and s.base or def return b > 0 and (s and s.current or def) / b or 0 end
    end
    local function set(f, v)
      v = tonumber(v) or 0
      if i then
        local field = ({ 'hp', 'mp', 'fp' })[i]
        if f == 'current' then local was = a[field] a[field] = v emit({ k = 'dyn', key = key, which = i - 1, cur = v, was = was })
        elseif f == 'base' then a.max = a.max or {} a.max[i] = v emit({ k = 'dyn', key = key, which = i - 1, base = v }) end
        return
      end
      a.stats = a.stats or {}
      local s = a.stats[name] or { base = get('base'), current = get('current') }
      a.stats[name] = s
      if f == 'current' then s.current = v elseif f == 'base' then s.base = v end
    end
    return mwse_partial('tes3statistic', setmetatable({}, { __index = function(_, f) return get(f) end, __newindex = function(_, f, v) set(f, v) end }))
  end
  -- A mobile (tes3mobileNPC, tes3mobileCreature, tes3mobilePlayer) over the scene's actor.
  local mobiles = {}
  function MW.mobile(key)
    local m = mobiles[key]
    if m then return m end
    local d = obj_of(key)
    local tag = key == 'player' and 'PLAYER' or (d and d.tag)
    if tag ~= 'NPC_' and tag ~= 'CREA' and tag ~= 'PLAYER' then return nil end
    local class = tag == 'CREA' and 'tes3mobileCreature' or tag == 'NPC_' and 'tes3mobileNPC' or 'tes3mobilePlayer'
    local stats = {}
    local function st(n) local s = stats[n] if not s then s = MW.stat(key, n) stats[n] = s end return s end
    local named = {}
    for _, n in ipairs({ 'health', 'magicka', 'fatigue' }) do named[n] = true end
    for _, n in ipairs(ATTR) do named[n] = true end
    if tag ~= 'CREA' then for _, n in ipairs(SKILL) do named[n] = true end end
    local t = {
      actorType = tag == 'CREA' and 0 or tag == 'NPC_' and 1 or 2,
      getSkillStatistic = function(_, i) local n = SKILL[(tonumber(i) or -1) + 1] return n and st(n) or nil end,
      getSkillValue = function(_, i) local n = SKILL[(tonumber(i) or -1) + 1] return n and st(n).current or 0 end,
      startCombat = function(_, target) local a = S.actors[key] if a then local r = type(target) == 'table' and (target.reference or target) or nil a.combat = type(r) == 'table' and rawget(r, '__key') or nil end end,
      stopCombat = function() local a = S.actors[key] if a then a.combat = nil end end,
    }
    m = setmetatable(t, { __index = function(_, k)
      if named[k] then return st(k) end
      local a = S.actors[key] or {}
      if k == 'reference' then return MW.ref(key) end
      if k == 'object' then return MW.ref(key).object end
      if k == 'position' then return MW.ref(key).position end
      if k == 'cell' then return MW.ref(key).cell end
      if k == 'isDead' then return a.dead == true end
      if k == 'inCombat' then return a.combat ~= nil end
      if k == 'health' then return st('health') end
      if k == 'encumbrance' then
        local w = 0
        for id, n in pairs(a.items or {}) do local o = MW.object(id) w = w + (o and tonumber(o.weight) or 0) * n end
        return mwse_partial('tes3statistic', { base = 0, current = w, normalized = 0 })
      end
      if k == 'attributes' then local l = {} for i, n in ipairs(ATTR) do l[i] = st(n) end return l end
      if k == 'skills' then if tag == 'CREA' then return nil end local l = {} for i, n in ipairs(SKILL) do l[i] = st(n) end return l end
      if k == 'level' then local o = MW.ref(key).object return o and tonumber(rawget(o, 'level')) or 1 end
      if k == 'actionData' then return { target = a.combat and MW.mobile(a.combat) or nil } end
    end })
    m = mwse_partial(class, m)
    mobiles[key] = m
    return m
  end
  function MW.statChange(t, add)
    if type(t) ~= 'table' then error('tes3.setStatistic: a table', 3) end
    local ref = t.reference or (t.mobile and t.mobile.reference)
    local key = type(ref) == 'table' and rawget(ref, '__key') or (ref ~= nil and MW.find(ref)) or nil
    if not key then return end
    local name = t.name or (t.attribute and ATTR[t.attribute + 1]) or (t.skill and SKILL[t.skill + 1])
    if not name then error('tes3.setStatistic: a name, attribute or skill', 3) end
    local s = MW.stat(key, name)
    local function put(f, v) if v ~= nil then s[f] = (add and s[f] or 0) + v end end
    if t.value ~= nil then put('base', t.value) put('current', t.value) end
    put('base', t.base)
    put('current', t.current)
  end
  -- The page's SDL scan codes as MWSE's DirectInput ones (tes3.scanCode).
  MW.DIK = { [41] = 1, [30] = 2, [31] = 3, [32] = 4, [33] = 5, [34] = 6, [35] = 7, [36] = 8, [37] = 9, [38] = 10, [39] = 11, [45] = 12, [46] = 13,
    [42] = 14, [43] = 15, [20] = 16, [26] = 17, [8] = 18, [21] = 19, [23] = 20, [28] = 21, [24] = 22, [12] = 23, [18] = 24, [19] = 25,
    [47] = 26, [48] = 27, [40] = 28, [224] = 29, [4] = 30, [22] = 31, [7] = 32, [9] = 33, [10] = 34, [11] = 35, [13] = 36, [14] = 37,
    [15] = 38, [51] = 39, [52] = 40, [53] = 41, [225] = 42, [49] = 43, [29] = 44, [27] = 45, [6] = 46, [25] = 47, [5] = 48, [17] = 49,
    [16] = 50, [54] = 51, [55] = 52, [56] = 53, [229] = 54, [85] = 55, [226] = 56, [44] = 57, [57] = 58, [58] = 59, [59] = 60, [60] = 61,
    [61] = 62, [62] = 63, [63] = 64, [64] = 65, [65] = 66, [66] = 67, [67] = 68, [83] = 69, [71] = 70, [95] = 71, [96] = 72, [97] = 73,
    [86] = 74, [92] = 75, [93] = 76, [94] = 77, [87] = 78, [89] = 79, [90] = 80, [91] = 81, [98] = 82, [99] = 83, [68] = 87, [69] = 88,
    [88] = 156, [228] = 157, [84] = 181, [70] = 183, [230] = 184, [72] = 197, [74] = 199, [82] = 200, [75] = 201, [80] = 203, [79] = 205,
    [77] = 207, [81] = 208, [78] = 209, [73] = 210, [76] = 211, [227] = 219, [231] = 220, [101] = 221 }
end
local mwse_refs = {}
local tes3_mobilePlayer   -- set below, once the player's reference can be made
local function mwse_ref(key)
  if key == nil then return nil end
  local r = mwse_refs[key]
  if r then return r end
  local REF = {}
  REF.__index = function(_, k)
    local d = obj_of(key)
    if k == 'position' then local p = d and d.pos or { 0, 0, 0 } return v3(p[1], p[2], p[3]) end
    if k == 'orientation' then local o = d and d.rot or { 0, 0, d and d.yaw or 0 } return v3(o[1] or 0, o[2] or 0, o[3] or 0) end
    if k == 'id' then return key == 'player' and 'PlayerSaveGame' or (d and d.id) or key end
    -- Its object from the load order (`MW.object`), with what this reference carries; a stand-in
    -- with the id where the load order has none.
    if k == 'baseObject' or k == 'object' then
      local id = key == 'player' and 'player' or (d and d.id) or key
      local o = MW.object(id)
      if not o then o = mwse_partial('tes3object', { id = id, name = id }) end
      if k == 'object' and (d and (d.tag == 'NPC_' or d.tag == 'CREA' or d.tag == 'CONT') or key == 'player') then
        return setmetatable({ inventory = MW.inventory(key) }, { __index = o })
      end
      return o
    end
    if k == 'cell' then return mwse_cellOf(d and d.cell or S.player.cell) end
    if k == 'disabled' then return d ~= nil and d.enabled == false end
    if k == 'scale' then return d and d.scale or 1 end
    if k == 'mobile' then return key == 'player' and tes3_mobilePlayer or MW.mobile(key) end
    -- A reference's own Lua tables, as MWSE gives each (`data` is kept in the save; here, the run).
    if k == 'data' or k == 'tempData' then local t = {} rawset(_, k, t) return t end
    -- The calls MWSE documents for references (and what they inherit): typed, said once.
    if MWSE_API and type(k) == 'string' then
      local f = api_look('tes3reference', k, 'tes3reference', false, nil, MWSE_API)
      if f ~= nil then return f end
    end
    once('mwse:ref.' .. tostring(k), 'skip', 'tes3reference.' .. tostring(k) .. ' is not run in the preview')
    return nil
  end
  REF.__tostring = function() return 'tes3reference: ' .. tostring(key) end
  r = setmetatable({ __key = key }, REF)
  mwse_refs[key] = r
  return r
end
MW.ref = mwse_ref
-- tes3.mobilePlayer: the player's mobile (`MW.mobile`), made once MWSE's surface is read.
local function mwse_keyOf(ref) return type(ref) == 'table' and rawget(ref, '__key') or nil end
local mwse_find
mwse_find = function(id)
  if type(id) == 'table' then return mwse_keyOf(id) end
  local want = string.lower(tostring(id or ''))
  if want == 'player' or want == 'playersavegame' then return 'player' end
  for k, d in pairs(S.objects) do if d.id and string.lower(d.id) == want then return k end end
  return nil
end
MW.find = mwse_find

local function mwse_fire(name, e, filter)
  local list = mwse_ev[name]
  if not list or #list == 0 then return e end
  e = e or {}
  e.eventType = name
  for _, h in ipairs(list) do
    if not h.inst.dead and (h.filter == nil or h.filter == filter) then
      local _, ret = call(h.inst, h.fn, e)
      if ret == false then e.block = true end
      if e.claim or ret == false then break end
    end
  end
  return e
end

local function mwse_timer_start(t, kind)
  if type(t) ~= 'table' or type(t.callback) ~= 'function' then error('timer.start: a table with a callback is needed', 2) end
  local tm = { duration = tonumber(t.duration) or 0, cb = t.callback, left = t.iterations or 1, kind = t.type or kind or 1, inst = current, state = 0, data = t.data }
  tm.at = tm.duration
  tm.timeLeft = tm.duration
  tm.cancel = function() tm.state = 2 return true end
  tm.pause = function() if tm.state == 0 then tm.state = 1 return true end return false end
  tm.resume = function() if tm.state == 1 then tm.state = 0 return true end return false end
  tm.reset = function() tm.at = tm.duration tm.state = 0 end
  mwse_timers[#mwse_timers + 1] = tm
  return tm
end
local function mwse_timers_step(dt)
  local game = dt * 30 / 3600       -- a game hour at the timescale of 30
  local due = {}
  for _, tm in ipairs(mwse_timers) do
    if tm.state == 0 and not tm.inst.dead then
      tm.at = tm.at - (tm.kind == 3 and game or dt)
      tm.timeLeft = math.max(0, tm.at)
      if tm.at <= 0 then due[#due + 1] = tm end
    end
  end
  for _, tm in ipairs(due) do
    if tm.state == 0 then
      call(tm.inst, tm.cb, { timer = tm, data = tm.data })
      if tm.left == -1 or tm.left > 1 then
        if tm.left > 1 then tm.left = tm.left - 1 end
        tm.at = tm.at + math.max(tm.duration, 1e-3)
      else tm.state = 2 end
    end
  end
  local live = {}
  for _, tm in ipairs(mwse_timers) do if tm.state ~= 2 and not tm.inst.dead then live[#live + 1] = tm end end
  mwse_timers = live
end

local function mwse_copy(t, seen)
  if type(t) ~= 'table' then return t end
  seen = seen or {}
  if seen[t] then return seen[t] end
  local c = {} seen[t] = c
  for k, v in pairs(t) do c[mwse_copy(k, seen)] = mwse_copy(v, seen) end
  return c
end


------------------------------------------------- MWSE's additions to Lua's libraries
-- MWSE adds to `table` and `string` (core/lib: `table.copy`, `string.startswith`...), and the
-- mods use them on every other line: the documented ones, done here in plain Lua. Found by
-- running the Nexus dump's MWSE mods (github.com/MWSE/morrowind-nexus-lua-dump, 2026-11-23).
local function mwse_deep(t, seen)
  if type(t) ~= 'table' then return t end
  seen = seen or {}
  if seen[t] then return seen[t] end
  local c = {} seen[t] = c
  for k, v in pairs(t) do c[mwse_deep(k, seen)] = mwse_deep(v, seen) end
  return c
end
local function mwse_equal(a, b)
  if a == b then return true end
  if type(a) ~= 'table' or type(b) ~= 'table' then return false end
  for k, v in pairs(a) do if not mwse_equal(v, b[k]) then return false end end
  for k in pairs(b) do if a[k] == nil then return false end end
  return true
end
local function mwse_sorted(list, sort)
  if sort == true then table.sort(list, function(x, y) if type(x) == type(y) and (type(x) == 'number' or type(x) == 'string') then return x < y end return tostring(x) < tostring(y) end)
  elseif type(sort) == 'function' then table.sort(list, sort) end
  return list
end
local function mwse_copymissing(to, from)
  for k, v in pairs(from or {}) do
    if to[k] == nil then to[k] = mwse_deep(v)
    elseif type(to[k]) == 'table' and type(v) == 'table' then mwse_copymissing(to[k], v) end
  end
  return to
end
local MWSE_TABLE = {
  copy = function(from, to) to = to or {} for k, v in pairs(from or {}) do to[k] = mwse_deep(v) end return to end,
  deepcopy = function(t) return mwse_deep(t) end,
  shallowcopy = function(t) local c = {} for k, v in pairs(t or {}) do c[k] = v end return c end,
  copymissing = mwse_copymissing,
  clear = function(t) for k in pairs(t) do t[k] = nil end end,
  empty = function(t) return next(t) == nil end,
  isempty = function(t) return next(t) == nil end,
  size = function(t) local n = 0 for _ in pairs(t) do n = n + 1 end return n end,
  find = function(t, v) for k, x in pairs(t) do if x == v then return k end end return nil end,
  contains = function(t, v) for _, x in pairs(t) do if x == v then return true end end return false end,
  removevalue = function(t, v)
    for k, x in pairs(t) do
      if x == v then if type(k) == 'number' and k <= #t then table.remove(t, k) else t[k] = nil end return true end
    end
    return false
  end,
  invert = function(t) local r = {} for k, v in pairs(t) do r[v] = k end return r end,
  keys = function(t, sort) local r = {} for k in pairs(t) do r[#r + 1] = k end return mwse_sorted(r, sort) end,
  values = function(t, sort) local r = {} for _, v in pairs(t) do r[#r + 1] = v end return mwse_sorted(r, sort) end,
  equal = mwse_equal, isequal = mwse_equal,
  isarray = function(t) local n = 0 for _ in pairs(t) do n = n + 1 end return n == #t end,
  get = function(t, k, d) local v = t[k] if v == nil then return d end return v end,
  getorset = function(t, k, d) local v = t[k] if v == nil then t[k] = d v = d end return v end,
  getset = function(t, k, d) local v = t[k] if v == nil then t[k] = d v = d end return v end,
  swap = function(t, k, v) local old = t[k] t[k] = v return old end,
  choice = function(t) local ks = {} for k in pairs(t) do ks[#ks + 1] = k end if #ks == 0 then return nil end local k = ks[math.random(#ks)] return t[k], k end,
  shuffle = function(t, n) n = n or #t for i = n, 2, -1 do local j = math.random(i) t[i], t[j] = t[j], t[i] end return t end,
  new = function() return {} end,
  wrapindex = function(t, i) local n = #t if n == 0 then return nil end return ((i - 1) % n) + 1 end,
  filter = function(t, f, ...) local r = {} for k, v in pairs(t) do if f(k, v, ...) then r[k] = v end end return r end,
  filterarray = function(t, f, ...) local r = {} for i, v in ipairs(t) do if f(i, v, ...) then r[#r + 1] = v end end return r end,
  map = function(t, f, ...) local r = {} for k, v in pairs(t) do r[k] = f(k, v, ...) end return r end,
  findminscore = function(t, f)
    local bk, bv, bs
    for k, v in pairs(t) do local sc = f(v) if sc and (bs == nil or sc < bs) then bk, bv, bs = k, v, sc end end
    return bk, bv, bs
  end,
  sortedpairs = function(t, f)
    local ks = mwse_sorted((function() local r = {} for k in pairs(t) do r[#r + 1] = k end return r end)(), f or true)
    local i = 0
    return function() i = i + 1 local k = ks[i] if k ~= nil then return k, t[k] end end
  end,
  binsearch = function(t, v, f)
    local lo, hi = 1, #t
    while lo <= hi do
      local mid = math.floor((lo + hi) / 2)
      local x = f and f(t[mid]) or t[mid]
      if x == v then return mid elseif x < v then lo = mid + 1 else hi = mid - 1 end
    end
    return nil
  end,
  bininsert = function(t, v, f)
    local lo, hi = 1, #t
    local key = f and f(v) or v
    while lo <= hi do
      local mid = math.floor((lo + hi) / 2)
      local x = f and f(t[mid]) or t[mid]
      if key < x then hi = mid - 1 else lo = mid + 1 end
    end
    table.insert(t, lo, v)
    return lo
  end,
  traverse = function(t, key)
    key = key or 'children'
    local stack, i = {}, 0
    for _, c in ipairs(type(t) == 'table' and (t[key] or t) or {}) do stack[#stack + 1] = c end
    return function()
      i = i + 1
      local n = stack[i]
      if n ~= nil and type(n) == 'table' and type(n[key]) == 'table' then for _, c in ipairs(n[key]) do stack[#stack + 1] = c end end
      return n
    end
  end,
  makereadonly = function(t) return setmetatable({}, { __index = t, __newindex = function() error('this table is read-only', 2) end }) end,
}
local MWSE_STRING = {
  startswith = function(s, p) return string.sub(s, 1, #p) == p end,
  endswith = function(s, p) return p == '' or string.sub(s, -#p) == p end,
  trim = function(s) return (string.gsub(s, '^%s*(.-)%s*$', '%1')) end,
  split = function(s, sep) sep = sep or '%s' local r = {} for x in string.gmatch(s, '([^' .. sep .. ']+)') do r[#r + 1] = x end return r end,
  insert = function(s, s2, pos) pos = pos or #s return string.sub(s, 1, pos) .. s2 .. string.sub(s, pos + 1) end,
  multifind = function(s, pats, init, plain)
    for _, p in ipairs(pats) do local a, b = string.find(s, p, init, plain) if a then return p, a, b end end
    return nil
  end,
}
-- MWSE's logger (`mwse.Logger`, and the older `require('logging.logger')`): a working one, its
-- lines into the preview's log at its level (INFO unless the mod says).
local LOG_LEVELS = { NONE = 0, ERROR = 1, WARN = 2, INFO = 3, DEBUG = 4, TRACE = 5 }
local function mwse_logger_lib(inst)
  local L = { logLevel = { none = 'NONE', error = 'ERROR', warn = 'WARN', info = 'INFO', debug = 'DEBUG', trace = 'TRACE' } }
  local byName = {}
  local M = {}
  M.__index = M
  local function lv(x)
    if type(x) == 'number' then return x end
    return LOG_LEVELS[string.upper(tostring(x or 'INFO'))] or 3
  end
  function L.new(o)
    if type(o) ~= 'table' then o = { modName = o } end
    local name = o.modName or o.name or o.moduleName or inst.path
    local self = setmetatable({ modName = name, moduleName = o.moduleName, level = lv(o.level or o.logLevel) }, M)
    byName[name] = self
    return self
  end
  L.getLogger = function(name) return byName[name] or L.new({ modName = name }) end
  L.get = L.getLogger
  L.getLoggers = function() local r = {} for _, l in pairs(byName) do r[#r + 1] = l end return r end
  local function say(self, n, tag, fmt, ...)
    if (self.level or 3) < n then return end
    local text = fmt
    if select('#', ...) > 0 then local ok, s = pcall(string.format, tostring(fmt), ...) text = ok and s or tostring(fmt) end
    if type(text) == 'function' then local ok, s = pcall(text) text = ok and s or '' end
    log('print', inst.path, '[' .. tostring(self.modName) .. (self.moduleName and ('.' .. self.moduleName) or '') .. '] ' .. tag .. ': ' .. tostring(text))
  end
  function M:error(f, ...) say(self, 1, 'ERROR', f, ...) end
  function M:warn(f, ...) say(self, 2, 'WARN', f, ...) end
  function M:info(f, ...) say(self, 3, 'INFO', f, ...) end
  function M:debug(f, ...) say(self, 4, 'DEBUG', f, ...) end
  function M:trace(f, ...) say(self, 5, 'TRACE', f, ...) end
  function M:assert(c, f, ...) if not c then say(self, 1, 'ERROR', f, ...) end return c end
  function M:setLogLevel(x) self.level = lv(x) end
  M.setLevel = M.setLogLevel
  function M:getLevelString() for k, v in pairs(LOG_LEVELS) do if v == self.level then return k end end return 'INFO' end
  function M:setModName(n) self.modName = n end
  function M:setModuleName(n) self.moduleName = n end
  function M:setOutputFile() end
  function M:setFormatter() end
  function M:setIncludeTimestamp() end
  function M:setAbbreviateHeader() end
  function M:writeInitMessage() end
  function M:doLog(lvl, f, ...) say(self, lv(lvl), tostring(lvl), f, ...) end
  return L
end

local function mwse_env(inst, root)
  tes3_mobilePlayer = tes3_mobilePlayer or MW.mobile('player')
  local env = sandbox(inst)
  for k, v in pairs(MWSE_TABLE) do env.table[k] = v end
  for k, v in pairs(MWSE_STRING) do env.string[k] = v end
  local logging = mwse_logger_lib(inst)
  local loaded = { ['logging.logger'] = logging }
  -- `require('author.mod.config')`: MWSE/mods/author/mod/config.lua (or MWSE/lua/..., or a
  -- library in MWSE/lib/...); MWSE's own modules and Lua's C ones are not here.
  env.require = function(name)
    if loaded[name] ~= nil then return loaded[name] end
    local file = string.lower(tostring(name):gsub('%.', '/'))
    local text
    for _, base in ipairs({ 'mwse/mods/', 'mwse/lua/', 'mwse/lib/', root }) do
      text = sources[base .. file .. '.lua'] or sources[base .. file .. '/init.lua']
      if text then break end
    end
    local v
    if text then
      local f, err = loadIn(text, '@' .. file .. '.lua', env)
      if not f then error(err, 2) end
      v = f(name)
      if v == nil then v = true end
    else
      local doc = MWSE_API and MWSE_API.types[tostring(name)]
      v = doc and api_fill({}, tostring(name), tostring(name), true, nil, MWSE_API) or mwse_stub('require("' .. tostring(name) .. '")')
      once('mwse:pkg:' .. name, 'skip', tostring(name) .. ' is not run in the preview')
    end
    loaded[name] = v
    return v
  end
  env.include = function(name) local ok, v = pcall(env.require, name) if ok then return v end return nil end
  -- MWSE's `dofile('author.mod.file')`: the mod's own file, read again each time (no other files).
  env.dofile = function(name)
    local file = string.lower(tostring(name)):gsub('\\', '/'):gsub('%.lua$', '')
    file = file:gsub('^data files/', ''):gsub('^mwse/mods/', ''):gsub('%.', '/')
    for _, base in ipairs({ 'mwse/mods/', 'mwse/lua/', root }) do
      local text = sources[base .. file .. '.lua']
      if text then
        local f, err = loadIn(text, '@' .. base .. file .. '.lua', env)
        if not f then error(err, 2) end
        return f()
      end
    end
    error('cannot open ' .. tostring(name) .. ' (only the mods\' own files are read in the preview)', 2)
  end
  -- MWSE's `debug.log` and where a chunk came from (mods find their own folder by it); none of
  -- Lua's debug library.
  env.debug = {
    log = function(v) log('print', inst.path, tostring(v)) return v end,
    traceback = function(m) return tostring(m or '') end,
    getinfo = function() return { source = '@' .. inst.path, short_src = inst.path, currentline = 0, what = 'Lua' } end,
  }
  -- No files are read or written in the preview: `io.open` answers nil, as for a missing file.
  -- Reading a text file of the data folders (`luafiles`); nothing is written.
  local function readable(f)
    local t = hostAsk('@file', tostring(f or ''))
    return type(t) == 'string' and t or nil
  end
  env.io = {
    open = function(f, mode)
      if mode and tostring(mode):find('[wa+]') then
        once('mwse:io.write', 'skip', 'io.open for writing is not run in the preview (no files are written)')
        return nil, tostring(f) .. ': not written in the preview'
      end
      local t = readable(f)
      if not t then return nil, tostring(f) .. ': No such file or directory' end
      return vfsFile(t)
    end,
    lines = function(f) local t = readable(f) if not t then error(tostring(f) .. ': No such file or directory', 2) end return vfsFile(t):lines() end,
  }
  env.os.remove = function() return nil, 'not in the preview' end
  env.os.rename = function() return nil, 'not in the preview' end
  env.os.exit = function() once('mwse:os.exit', 'skip', 'os.exit is not run in the preview') end
  env.mwse = mwse_partial('mwse', {
    version = 21000000, buildDate = 20260101,
    log = function(fmt, ...) local ok, s = pcall(string.format, tostring(fmt), ...) log('print', inst.path, ok and s or tostring(fmt)) end,
    -- What was saved this run, else the mod's file (Data Files/MWSE/config/<name>.json, `luafiles`),
    -- with the defaults filling what it lacks, as MWSE's.
    loadConfig = function(name, defaults)
      local saved = mwse_config[tostring(name)]
      local t = saved and json.decode(saved) or nil
      if t == nil then
        local text = hostAsk('@file', 'mwse/config/' .. string.lower(tostring(name)) .. '.json')
        if type(text) == 'string' then local ok, v = pcall(json.decode, text) if ok and type(v) == 'table' then t = v end end
      end
      if type(defaults) == 'table' then
        t = t or {}
        mwse_copymissing(t, defaults)
      end
      return t
    end,
    saveConfig = function(name, t) mwse_config[tostring(name)] = json.encode(t) return true end,
    registerModConfig = function(name) once('mwse:mcm:' .. tostring(name), 'skip', 'the Mod Config Menu (' .. tostring(name) .. ') is not drawn in the preview') end,
    getVersion = function() return 21000000 end,
    Logger = logging,
    logLevel = logging.logLevel,
    memory = mwse_stub('mwse.memory'),
    -- A mod's strings (`i18n/eng.lua`, by key or dotted path), `%{name}` filled from `data`.
    loadTranslations = function(mod)
      local dir = string.lower(tostring(mod)):gsub('\\', '/'):gsub('%.', '/')
      local t
      for _, base in ipairs({ 'mwse/mods/', 'mwse/lua/' }) do
        local text = sources[base .. dir .. '/i18n/eng.lua']
        if text then local f = loadIn(text, '@' .. base .. dir .. '/i18n/eng.lua', env) if f then local ok, v = pcall(f) if ok and type(v) == 'table' then t = v end end break end
      end
      t = t or {}
      return function(key, data)
        local v = t[key]
        if v == nil then v = t for part in string.gmatch(tostring(key), '[^%.]+') do v = type(v) == 'table' and v[part] or nil end end
        if type(v) ~= 'string' then return tostring(key) end
        if type(data) == 'table' then v = v:gsub('%%{(%w+)}', function(n) return data[n] ~= nil and tostring(data[n]) or '%{' .. n .. '}' end) end
        return v
      end
    end,
  })
  env.event = {
    register = function(name, fn, opts)
      if type(fn) ~= 'function' then error('event.register: a function is needed', 2) end
      local list = mwse_ev[name] or {}
      mwse_ev[name] = list
      local h = { fn = fn, inst = inst, priority = opts and opts.priority or 0, filter = opts and opts.filter }
      list[#list + 1] = h
      table.sort(list, function(a, b) return a.priority > b.priority end)
    end,
    unregister = function(name, fn, opts)
      local list = mwse_ev[name] or {}
      for i = #list, 1, -1 do if list[i].fn == fn and list[i].filter == (opts and opts.filter) then table.remove(list, i) end end
    end,
    isRegistered = function(name, fn, opts)
      for _, h in ipairs(mwse_ev[name] or {}) do if h.fn == fn and h.filter == (opts and opts.filter) then return true end end
      return false
    end,
    trigger = function(name, payload, opts) return mwse_fire(name, payload, opts and opts.filter) end,
  }
  env.timer = { real = 1, simulate = 2, game = 3, active = 0, paused = 1, expired = 2,
    start = function(t) return mwse_timer_start(t, 2) end,
    delayOneFrame = function(cb, kind) return mwse_timer_start({ duration = 0, callback = cb, type = kind }, 2) end,
  }
  -- `json.loadfile('config/x')`: Data Files/MWSE/config/x.json (what `savefile` kept this run first).
  local jsonSaved = mwse_jsonfiles
  env.json = { encode = function(t) return json.encode(t) end, decode = function(s) return json.decode(s) end,
    loadfile = function(n)
      local k = string.lower(string.gsub(tostring(n), '\\', '/'))
      if jsonSaved[k] then return json.decode(jsonSaved[k]) end
      local text = hostAsk('@file', 'mwse/' .. k .. '.json')
      if type(text) ~= 'string' then return nil end
      local ok, v = pcall(json.decode, text)
      return ok and v or nil
    end,
    savefile = function(n, t) jsonSaved[string.lower(string.gsub(tostring(n), '\\', '/'))] = json.encode(t) return true end }
  -- MWSE's TOML (`luafiles`, Gardenfell's reader): a file of the data folders, or text, as data.
  env.toml = mwse_partial('toml', {
    decode = function(text) return hostAsk('@tomltext', tostring(text or ''), true) end,
    loadFile = function(path) return hostAsk('@toml', tostring(path or '')) end,
    loadMetadata = function(mod) return hostAsk('@toml', tostring(mod or '') .. '-metadata.toml') end,
  })
  env.tes3 = mwse_partial('tes3', {
    player = mwse_ref('player'),
    mobilePlayer = tes3_mobilePlayer,
    objectType = mwse_enum('objectType'), event = mwse_enum('event'), scanCode = mwse_enum('scanCode'),
    effect = mwse_enum('effect'), skill = mwse_enum('skill'), attribute = mwse_enum('attribute'),
    getPlayerRef = function() return mwse_ref('player') end,
    -- The old getters MWSE still answers (deprecated, but in use).
    getMobilePlayer = function() return tes3_mobilePlayer end,
    -- A key held over the Preview, by MWSE's scan code (the page's SDL codes, `MW.DIK`).
    isKeyDown = function(code) for sdl, dik in pairs(MW.DIK) do if dik == code and S.keysDown[sdl] then return true end end return false end,
    getPlayerCell = function() return mwse_cellOf(S.player.cell) end,
    getReference = function(id) local k = mwse_find(id) return k and mwse_ref(k) or nil end,
    -- Any object of the load order (`MW.object`, `luarec`: every kind tes3.getObject answers for,
    -- levelled lists, body parts and sounds too), with MWSE's names and its links as objects.
    getObject = function(id)
      local o = MW.object(type(id) == 'table' and id.id or id)
      if o then return o end
      local k = mwse_find(id)
      if k then return mwse_ref(k).baseObject end
      return nil
    end,
    -- A new reference of an object (MWSE's createReference): placed by the page, its scripts
    -- attached, `referenceActivated` sent.
    createReference = function(t)
      if type(t) ~= 'table' or t.object == nil then error('tes3.createReference: a table with an object', 2) end
      local o = MW.object(type(t.object) == 'table' and t.object.id or t.object)
      local id = o and o.id or string.lower(type(t.object) == 'table' and tostring(t.object.id) or tostring(t.object))
      local p = t.position or S.player.pos
      local x, y, z = p.x or p[1] or 0, p.y or p[2] or 0, p.z or p[3] or 0
      local r = t.orientation
      local rot = r and { r.x or r[1] or 0, r.y or r[2] or 0, r.z or r[3] or 0 } or { 0, 0, 0 }
      local c = t.cell
      local cell
      if type(c) == 'table' and c.isInterior then cell = { name = c.id, ext = false }
      elseif type(c) == 'string' then cell = { name = c, ext = false }
      else cell = { name = '', ext = true, gx = floor(x / 8192), gy = floor(y / 8192) } end
      MW.made = MW.made + 1
      local key = 'mwse:' .. MW.made
      local tag = ''
      if o then for k4, v in pairs({ NPC_ = 1, CREA = 1, WEAP = 1, ARMO = 1, CLOT = 1, MISC = 1, BOOK = 1, ALCH = 1, INGR = 1, LIGH = 1, APPA = 1, LOCK = 1, PROB = 1, REPA = 1, CONT = 1, DOOR = 1, ACTI = 1, STAT = 1 }) do if MW.tagNum(k4) == o.objectType and v then tag = k4 end end end
      S.objects[key] = { id = id, tag = tag, pos = { x, y, z }, rot = rot, start = { x, y, z }, scale = tonumber(t.scale) or 1, enabled = true, cell = cell,
        model = o and o.mesh and ('meshes/' .. string.lower(o.mesh)) or nil }
      emit({ k = 'create', key = key, id = id, cell = cell.ext and '' or cell.name, pos = { x, y, z }, rz = rot[3] })
      attach(key)
      local ref = mwse_ref(key)
      mwse_fire('referenceActivated', { reference = ref }, ref)
      return ref
    end,
    -- A cell by id (interior, or an exterior's name), by grid, or by a position in the exterior.
    getCell = function(t)
      if type(t) ~= 'table' then return nil end
      if t.id then
        local want = string.lower(tostring(t.id))
        local pc = S.player.cell
        if pc and string.lower(pc.name or '') == want then return mwse_cellOf(pc) end
        for _, d in pairs(S.objects) do local c = d.cell if c and string.lower(c.name or '') == want then return mwse_cellOf(c) end end
        return mwse_cellOf({ name = tostring(t.id), ext = false })
      end
      local x, y = t.x, t.y
      if t.position then local p = t.position x, y = floor((p.x or p[1] or 0) / 8192), floor((p.y or p[2] or 0) / 8192) end
      if x == nil or y == nil then return nil end
      return mwse_cellOf({ name = '', ext = true, gx = x, gy = y })
    end,
    -- What a reference carries, and items given or taken (the page's inventory too).
    getItemCount = function(t) local k = type(t) == 'table' and mwse_find(t.reference) return k and MW.inventory(k):count(t.item) or 0 end,
    addItem = function(t)
      local k = type(t) == 'table' and mwse_find(t.reference)
      if not k then return 0 end
      return MW.give(k, t.item, math.max(0, floor(tonumber(t.count) or 1)))
    end,
    removeItem = function(t)
      local k = type(t) == 'table' and mwse_find(t.reference)
      if not k then return 0 end
      return MW.give(k, t.item, -math.max(0, floor(tonumber(t.count) or 1)))
    end,
    -- A mobile's statistic set or changed by name, attribute or skill (tes3.attribute, tes3.skill).
    setStatistic = function(t) MW.statChange(t, false) end,
    modStatistic = function(t) MW.statChange(t, true) end,
    findGlobal = function(id)
      local g = S.globals[string.lower(tostring(id or ''))]
      local o = MW.object(id)
      if g and o then return setmetatable({ value = g.v }, { __index = o }) end
      return o
    end,
    messageBox = function(m, ...)
      local text = m
      if type(m) == 'table' then
        text = m.message
        if m.buttons then once('mwse:msgbuttons', 'skip', 'a message box\'s buttons are not answered in the preview') end
      else local ok, s = pcall(string.format, tostring(m), ...) text = ok and s or tostring(m) end
      emit({ k = 'msg', text = tostring(text or '') })
    end,
    playSound = function(t)
      local id = type(t) == 'table' and (t.sound and (type(t.sound) == 'table' and t.sound.id or t.sound)) or t
      emit({ k = 'sound', id = tostring(id or ''), vol = type(t) == 'table' and t.volume or nil })
    end,
    getGlobal = function(id) local g = S.globals[string.lower(tostring(id))] if g then return g.v end if string.lower(tostring(id)) == 'gamehour' then return S.hour end return nil end,
    setGlobal = function(id, v)
      local k = string.lower(tostring(id))
      if k == 'gamehour' then S.hour = v emit({ k = 'hour', v = v }) return true end
      local g = S.globals[k]
      if not g then return false end
      g.v = (g.kind == 'f') and v or (v >= 0 and math.floor(v) or -math.floor(-v))
      emit({ k = 'global', name = k, v = g.v })
      return true
    end,
    getSimulationTimestamp = function() return (S.day or 1) * 24 + (S.hour or 0) end,
    getCurrentWeather = function() return mwse_partial('tes3weather', { index = S.weather or 0, name = S.weathers[(S.weather or 0) + 1] }) end,
    positionCell = function(t)
      if type(t) ~= 'table' then return false end
      local k = t.reference and mwse_find(t.reference) or 'player'
      local d = k and obj_of(k)
      local p = t.position
      if not d or not p then return false end
      local x, y, z = p.x or p[1], p.y or p[2], p.z or p[3]
      d.pos = { x, y, z }
      emit({ k = 'place', key = k, pos = d.pos, by = current and current.path or nil })
      return true
    end,
    setEnabled = function(t)
      local k = type(t) == 'table' and mwse_find(t.reference)
      local d = k and obj_of(k)
      if not d or k == 'player' then return false end
      local on = t.enabled ~= false
      if t.toggle then on = d.enabled == false end
      d.enabled = on
      emit({ k = 'enable', key = k, on = on })
      return true
    end,
    isModActive = function(name) return S.contentIndex[string.lower(tostring(name))] ~= nil end,
    getFileExists = function() return false end,
    worldController = mwse_partial('tes3worldController', { hour = setmetatable({}, { __index = function(_, k) if k == 'value' then return S.hour end end }) }),
  })
  -- Every enumeration MWSE has (`tes3.gmst`, `tes3.weaponType`, `tes3.keybind`...), not only the
  -- six above: 60 of the dump's mods stopped at one.
  for name in pairs(MWSE_API and MWSE_API.enums or {}) do if rawget(env.tes3, name) == nil then rawset(env.tes3, name, mwse_enum(name)) end end
  rawset(env.tes3, 'getDataHandler', function() return env.tes3.dataHandler end)
  rawset(env.tes3, 'getGame', function() return env.tes3.game end)
  rawset(env.tes3, 'getWorldController', function() return env.tes3.worldController end)
  -- MWSE's classes are globals too (`tes3vector3.new`, `tes3matrix33.new`, `niSourceTexture.createFromPath`):
  -- each as its documented calls; a vector is a vector.
  setmetatable(env, { __index = function(t, k)
    if type(k) ~= 'string' or not (MWSE_API and MWSE_API.types[k]) or MWSE_API.libs[k] or not (k:match('^tes3') or k:match('^ni')) then return nil end
    local c = api_fill({}, k, k, false, nil, MWSE_API)
    if k == 'tes3vector3' then rawset(c, 'new', function(x, y, z) return v3(x, y, z) end) end
    if k == 'tes3vector2' then rawset(c, 'new', function(x, y) return v2(x, y) end) end
    rawset(t, k, c)
    return c
  end })
  -- The other libraries MWSE documents (`tes3ui`, `mge`, `lfs`, `mwscript`, `ni`, `toml`...): every call,
  -- typed; `event`, `timer` and `json` keep what they do here and get the rest.
  for lib in pairs(MWSE_API and MWSE_API.libs or {}) do
    if env[lib] == nil and lib ~= 'debug' and lib ~= 'os' and lib ~= 'string' and lib ~= 'table' and lib ~= 'math' and lib ~= 'include' then
      env[lib] = api_fill({}, lib, lib, true, nil, MWSE_API)
    end
  end
  for _, lib in ipairs({ 'event', 'timer', 'json' }) do if type(env[lib]) == 'table' then api_fill(env[lib], lib, lib, true, nil, MWSE_API) end end
  if not env.tes3ui then env.tes3ui = mwse_stub('tes3ui') end
  if not env.mge then env.mge = mwse_stub('mge') end
  if not env.lfs then env.lfs = mwse_stub('lfs') end
  return env
end

-- A cell's own name: an exterior square by its grid (their names repeat, or are empty).
local function mwse_cellKey(c) if not c then return nil end if c.ext ~= false then return '#' .. (c.gx or 0) .. ',' .. (c.gy or 0) end return string.lower(c.name or '') end
local mwse_cellObj
local function mwse_start(list)
  if list and #list > 0 and not MWSE_API and mwse_api_text then MWSE_API = json.decode(mwse_api_text) mwse_api_text = nil end
  for _, path in ipairs(list or {}) do
    local p = string.lower(path)
    local text = sources[p]
    if text then
      local inst = { path = path, key = nil, ctx = 'mwse', handlers = {}, events = {} }
      local root = p:match('^(.*/)main%.lua$') or ''
      inst.env = mwse_env(inst, root)
      local f, err = loadIn(text, '@' .. path, inst.env)
      if not f then log('error', path, err)
      else
        local ok = call(inst, f)
        if ok then mwse_on[#mwse_on + 1] = inst end
      end
    end
  end
  if #mwse_on == 0 then return end
  mwse_fire('initialized', {})
  -- Then the Mod Config Menu's (MWSE sends it once the mods are up; 865 of the dump's mods set
  -- their menu up in it, some their settings too). The menu is not drawn here.
  mwse_fire('modConfigReady', {})
  mwse_fire('loaded', { newGame = false, filename = 'preview', quickload = false })
  -- The HUD's menu, which the game makes as a save loads (mods add to it from uiActivated).
  local multi = mwse_partial('tes3uiElement', { name = 'MenuMulti', id = 0, visible = true })
  mwse_fire('uiActivated', { element = multi, newlyCreated = true }, 'MenuMulti')
  local c = S.player.cell
  mwse_cell = mwse_cellKey(c)
  mwse_cellObj = mwse_cellOf(c)
  mwse_fire('cellChanged', { cell = mwse_cellObj, previousCell = nil })
end

-- One frame: the cell entered, `enterFrame` and `simulate`, the timers. Activations are asked of
-- `activate` first (`mwse_activate`): one an MWSE mod blocks is not done.
local function mwse_step(dt)
  if #mwse_on == 0 then return end
  local c = S.player.cell
  local id = mwse_cellKey(c)
  if id ~= mwse_cell then
    local prev = mwse_cellObj
    mwse_cell = id
    mwse_cellObj = mwse_cellOf(c)
    mwse_fire('cellChanged', { cell = mwse_cellObj, previousCell = prev })
  end
  -- An actor's fight begun or ended (the page's AI, or a script's): combatStarted, combatStopped.
  for k, a in pairs(S.actors) do
    local now, was = a.combat, MW.combat[k]
    if now ~= was then
      MW.combat[k] = now
      if was ~= nil then mwse_fire('combatStopped', { actor = MW.mobile(k) }) end
      if now ~= nil then mwse_fire('combatStarted', { actor = MW.mobile(k), target = MW.mobile(now) }) end
    end
  end
  mwse_fire('enterFrame', { delta = dt, menuMode = false, timestamp = (S.day or 1) * 24 + (S.hour or 0) })
  mwse_fire('simulate', { delta = dt, menuMode = false, timestamp = (S.day or 1) * 24 + (S.hour or 0) })
  mwse_timers_step(dt)
end
-- A key pressed or let go over the Preview: `keyDown` or `keyUp` (filtered by its scan code) and `key`.
function MW.key(e, down)
  if #mwse_on == 0 then return end
  local code = MW.DIK[e.code]
  if not code then return end
  local ev = { keyCode = code, isShiftDown = e.shift == true, isControlDown = e.ctrl == true, isAltDown = e.alt == true, isSuperDown = false }
  mwse_fire(down and 'keyDown' or 'keyUp', ev, code)
  mwse_fire('key', { keyCode = code, pressed = down, isShiftDown = ev.isShiftDown, isControlDown = ev.isControlDown, isAltDown = ev.isAltDown, isSuperDown = false }, code)
end
local function mwse_activate(key, by)
  if #mwse_on == 0 then return false end
  local target = mwse_ref(key)
  local e = mwse_fire('activate', { activator = mwse_ref(by or 'player'), target = target }, target)
  return e and e.block == true
end

------------------------------------------------------------------- the frame, from the page
-- Each step's own time (Static 2026-11-24, "cut the OpenMW Lua round-trip latency"): reading the
-- frame and running the scripts, in ms, for the performance report's split of the round trip.
local stepT = { dec = 0, run = 0 }
local function status()
  local g, p, l, bad = 0, 0, 0, json.array()
  for _, i in ipairs(scripts) do
    if not i.dead then
      if i.ctx == 'global' then g = g + 1 elseif i.ctx == 'player' then p = p + 1 else l = l + 1 end
      if (i.errors or 0) > 0 then bad[#bad + 1] = i.path end
    end
  end
  for _, i in ipairs(mwse_on) do if (i.errors or 0) > 0 and not i.dead then bad[#bad + 1] = i.path end end
  local cost = {}
  for path, ms in pairs(costs) do cost[path] = math.floor(ms * 1000 + 0.5) / 1000 end
  return { global = g, player = p, ['local'] = l, mwse = #mwse_on, failing = bad, timers = #timers + #mwse_timers, cost = cost,
    t = { dec = math.floor(stepT.dec * 1000 + 0.5) / 1000, run = math.floor(stepT.run * 1000 + 0.5) / 1000 } }
end
local function answer()
  uiFlush()
  local out = { effects = json.array(OUT), log = json.array(LOG), status = status() }
  OUT, LOG, costs = {}, {}, {}
  return json.encode(out)
end

-- `{scripts: [{path, flags}], sources: {path: text}, files: [vfs paths], weathers: [names],
-- content: [content= names], apiRevision, mwse: [MWSE mods' main.lua paths]}`
function __wg_start(arg)
  local a = json.decode(arg)
  TABLE_EXT = a.tableExt == true
  registered = a.scripts or {}
  for p, t in pairs(a.sources or {}) do sources[string.lower(p)] = t end
  S.files = a.files or {}
  S.weathers = a.weathers or {}
  S.content = a.content or {}
  S.contentIndex = {}
  for i, n in ipairs(S.content) do
    local k = string.lower(n)
    if S.contentIndex[k] == nil then S.contentIndex[k] = i end
  end
  S.apiRevision = a.apiRevision
  -- settings.cfg's `[Game] difficulty` (core.getGameDifficulty); OpenMW's default is 0.
  S.difficulty = tonumber(a.difficulty) or 0
  S.gmst = a.gmst or {}
  S.gmstText = a.gmstText or {}
  -- The settings the player saved in OpenMW (`luafiles::storage_json`), before any script: the
  -- settings scripts only put a default where there is no value.
  local saved = a.storage or {}
  for _, side in ipairs({ { 'player', 'p:' }, { 'global', 'g:' } }) do
    for name, values in pairs(saved[side[1]] or {}) do
      if type(values) == 'table' then
        local sec = section(side[2] .. name)
        for k, v in pairs(values) do sec:set(k, revive(v)) end
      end
    end
  end
  if a.state then __wg_merge(a.state) end
  -- The mods' MENU scripts first, as OpenMW runs them before a game: once, for the settings
  -- groups they register (their defaults are what the player and global scripts then read),
  -- and not again - the preview has no menu for them to draw.
  for _, r in ipairs(registered) do
    if has(r.flags, 'MENU') then
      local i = instantiate(r.path, 'menu', 'menu')
      if i then i.dead = true end
    end
  end
  S.gameStarted = true
  for _, r in ipairs(registered) do
    if has(r.flags, 'GLOBAL') then instantiate(r.path, nil, 'global') end
  end
  for _, r in ipairs(registered) do
    if has(r.flags, 'PLAYER') then instantiate(r.path, 'player', 'player') end
  end
  -- MWSE mods' main.lua, after OpenMW's own (`mwse_start`).
  mwse_start(a.mwse)
  return answer()
end

-- What changed in the scene: `objects: {key: {id, tag, pos, rot, scale, enabled, cell} | false}`,
-- and the player, the clock, the weather, globals, actors, sounds and MWScript locals.
function __wg_merge(a)
  for k, d in pairs(a.objects or {}) do
    if d == false then
      if S.objects[k] then detach(k) S.objects[k] = nil end
    else
      local o = S.objects[k]
      if not o then o = {} S.objects[k] = o end
      for f, v in pairs(d) do o[f] = v end
      if not o.start then o.start = o.pos end
    end
  end
  if a.player then for f, v in pairs(a.player) do S.player[f] = v end end
  for _, f in ipairs({ 'hour', 'day', 'month', 'year', 'weather', 'musicPlaying', 'real' }) do if a[f] ~= nil then S[f] = a[f] end end
  for k, g in pairs(a.globals or {}) do S.globals[k] = g end
  -- An actor as the page has it now, keeping what only the scripts keep (its factions, base
  -- disposition, werewolf state and the stats MWSE's mobiles set).
  for k, x in pairs(a.actors or {}) do
    local was = S.actors[k]
    if was then for _, f in ipairs({ 'factions', 'disp', 'werewolf', 'stats' }) do if x[f] == nil then x[f] = was[f] end end end
    S.actors[k] = x
  end
  if a.sounds then S.sounds = {} for _, s in ipairs(a.sounds) do S.sounds[s] = true end end
  for k, m in pairs(a.mwlocals or {}) do S.mwlocals[k] = m end
  for k, v in pairs(a.journal or {}) do S.journal[k] = v end
  if a.anims then S.anims = a.anims end
end

-- `{dt, ...what changed, activations: [{key, by}]}` -> `{effects, log, status}`
function __wg_step(arg)
  local t0 = clock()
  local a = json.decode(arg)
  stepT.dec = (clock() - t0) * 1000
  __wg_merge(a)
  for k in pairs(a.objects or {}) do if S.objects[k] then attach(k) end end
  local dt = a.dt or 0
  -- Real time always runs (the page's clock when it sends one); simulation time at the scale a
  -- global script set, and not at all while the world is paused (world.pause).
  local paused = next(S.paused) ~= nil
  local sdt = paused and 0 or dt * S.simScale
  if a.real == nil then S.real = S.real + dt end
  S.rdt = dt
  S.sim = S.sim + sdt
  S.dt = sdt
  for _, e in ipairs(a.activations or {}) do if not mwse_activate(e.key, e.by) then activate(e.key, e.by) end end
  if a.screen then S.screen = a.screen end
  for _, e in ipairs(a.ui or {}) do __wg_ui_event(e.id, e.path, e.event, e.x, e.y, e.text, e) end
  -- Keys pressed over the Preview: player scripts' onKeyPress and onKeyRelease, and input.isKeyPressed;
  -- a key OpenMW binds an action to by default, that action's onInputAction (input.ACTION's id).
  INPUT.events = 0
  for _, e in ipairs(a.keys or {}) do
    INPUT.events = INPUT.events + 1
    S.keysDown[e.code] = e.down and true or nil
    MW.key(e, e.down == true)
    local key = { code = e.code, symbol = e.symbol or '', withShift = e.shift == true, withCtrl = e.ctrl == true, withAlt = e.alt == true, withSuper = false }
    -- In Play the page says which actions its own keys mean (`S.playFrame`).
    local action = not S.play and e.down and INPUT.keyAction[e.code]
    for _, i in ipairs(scripts) do
      if i.ctx == 'player' and not i.dead then
        call(i, e.down and i.handlers.onKeyPress or i.handlers.onKeyRelease, key)
        if action then call(i, i.handlers.onInputAction, action) end
      end
    end
  end
  S.playFrame()   -- Play's buttons, actions and events (luaplay.lua)
  -- What was typed into the Scripts panel's console: the player scripts' onConsoleCommand, with
  -- the mode a script set (OpenMW's console/player.lua: '' until `luap`, `luag` or `luas`) and
  -- the selected object a script chose.
  for _, cmd in ipairs(a.console or {}) do
    local sel = S.consoleSel and handle(S.consoleSel) or nil
    local any = false
    for _, i in ipairs(scripts) do
      if i.ctx == 'player' and not i.dead and i.handlers.onConsoleCommand then any = true call(i, i.handlers.onConsoleCommand, S.consoleMode or '', tostring(cmd), sel) end
    end
    if not any then emit({ k = 'console', text = 'No script takes console commands (OpenMW\'s console/player.lua is turned off)', color = 'ff2222' }) end
  end
  -- An exterior square entered for the first time: global scripts' onNewExterior (OpenMW's
  -- fish and the like are placed from it).
  local pc = S.player.cell
  if pc and pc.ext and pc.gx then
    local k = pc.gx .. ',' .. pc.gy
    if not S.exteriorsSeen[k] then
      S.exteriorsSeen[k] = true
      for _, i in ipairs(scripts) do
        if i.ctx == 'global' and not i.dead and i.handlers.onNewExterior then call(i, i.handlers.onNewExterior, cellOf(pc)) end
      end
    end
  end
  local g, l = globalQueue, localQueue
  globalQueue, localQueue = {}, {}
  local globals = {}
  for _, i in ipairs(scripts) do if i.ctx == 'global' and not i.dead then globals[#globals + 1] = i end end
  for _, e in ipairs(g) do deliver(globals, e[1], e[2]) end
  for _, e in ipairs(l) do deliver(byKey[e[1]] or {}, e[2], e[3]) end
  local due = {}
  for n = #timers, 1, -1 do if timers[n].at <= (timers[n].real and S.real or S.sim) then due[#due + 1] = timers[n] table.remove(timers, n) end end
  for n = #due, 1, -1 do local t = due[n] call(t.inst, type(t.cb) == 'table' and (named[t.inst.path .. '|' .. t.cb.name] or t.cb.fn) or t.cb, t.arg) end
  -- The input actions' values for this frame (OpenMW's bindings), before the player scripts read them.
  INPUT.frame(dt)
  for _, i in ipairs(scripts) do
    if not i.dead then
      if not paused then call(i, i.handlers.onUpdate, sdt) end
      if i.ctx == 'player' then call(i, i.handlers.onFrame, paused and S.play and 0 or dt) end
    end
  end
  S.playEnd()
  mwse_step(dt)
  local live = {}
  for _, i in ipairs(scripts) do if not i.dead then live[#live + 1] = i end end
  scripts = live
  -- The actors whose scripts move them (`self.controls`), what changed: the page moves them.
  for k, c in pairs(S.controls) do
    if k ~= 'player' then
      local sig = string.format('%g|%g|%g|%s', c.movement or 0, c.sideMovement or 0, c.yawChange or 0, tostring(c.run == true))
      if S.ctlSent[k] ~= sig and (sig ~= '0|0|0|false' or S.ctlSent[k]) then
        S.ctlSent[k] = sig
        emit({ k = 'controls', key = k, m = c.movement or 0, s = c.sideMovement or 0, y = c.yawChange or 0, run = c.run == true })
      end
    end
  end
  stepT.run = (clock() - t0) * 1000 - stepT.dec
  return answer()
end

function __wg_status() return json.encode(status()) end
