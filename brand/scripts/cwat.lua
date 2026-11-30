-- Draws "cwat", the black pixel kitten, procedurally: 5 growth stages x 8 animation frames, 32x32.
-- Run: aseprite -b --script brand/scripts/cwat.lua
local W, H = 32, 32
local FRAMES = { "idle", "blink", "tail1", "tail2", "sleep1", "sleep2", "happy", "sad" }
local STAGES = 5

local C = {
  body = Color{ r=14, g=14, b=20 },
  rim  = Color{ r=58, g=58, b=74 },
  out  = Color{ r=40, g=40, b=52 },
  eye  = Color{ r=240, g=181, b=74 },
  pupil= Color{ r=20, g=14, b=6 },
  pink = Color{ r=232, g=138, b=150 },
  white= Color{ r=245, g=240, b=230 },
  scarf= Color{ r=208, g=72, b=60 },
  scarf2=Color{ r=150, g=44, b=38 },
  glass= Color{ r=170, g=200, b=230 },
  cap  = Color{ r=30, g=30, b=38 },
  tassel=Color{ r=240, g=181, b=74 },
  z    = Color{ r=150, g=170, b=210 },
  tear = Color{ r=120, g=180, b=240 },
}

local function px(img, x, y, c)
  x, y = math.floor(x + 0.5), math.floor(y + 0.5)
  if x >= 0 and x < W and y >= 0 and y < H then img:drawPixel(x, y, c) end
end
local function get(img, x, y)
  if x < 0 or x >= W or y < 0 or y >= H then return 0 end
  return img:getPixel(x, y)
end
local function ellipse(img, cx, cy, rx, ry, c)
  for y = math.floor(cy - ry), math.ceil(cy + ry) do
    for x = math.floor(cx - rx), math.ceil(cx + rx) do
      local dx, dy = (x - cx) / rx, (y - cy) / ry
      if dx*dx + dy*dy <= 1.0 then px(img, x, y, c) end
    end
  end
end
local function tri(img, x1,y1, x2,y2, x3,y3, c)
  local minx, maxx = math.floor(math.min(x1,x2,x3)), math.ceil(math.max(x1,x2,x3))
  local miny, maxy = math.floor(math.min(y1,y2,y3)), math.ceil(math.max(y1,y2,y3))
  local function s(ax,ay,bx,by,cx,cy) return (ax-cx)*(by-cy)-(bx-cx)*(ay-cy) end
  for y = miny, maxy do for x = minx, maxx do
    local d1, d2, d3 = s(x,y,x1,y1,x2,y2), s(x,y,x2,y2,x3,y3), s(x,y,x3,y3,x1,y1)
    local neg = d1 < 0 or d2 < 0 or d3 < 0
    local pos = d1 > 0 or d2 > 0 or d3 > 0
    if not (neg and pos) then px(img, x, y, c) end
  end end
end


-- Composite `layer` onto `img`: 1px outline around the layer (over anything below), rim light on its top-left edge.
local function stamp(img, layer)
  local m = {}
  for y = -1, H do m[y] = {} for x = -1, W do m[y][x] = get(layer, x, y) ~= 0 end end
  for y = 0, H-1 do for x = 0, W-1 do
    if not m[y][x] and (m[y-1][x] or m[y+1][x] or m[y][x-1] or m[y][x+1]) then px(img, x, y, C.out) end
  end end
  for y = 0, H-1 do for x = 0, W-1 do
    if m[y][x] then
      local c = layer:getPixel(x, y)
      if c == C.body.rgbaPixel and (not m[y-1][x] or not m[y][x-1]) then px(img, x, y, C.rim) else img:drawPixel(x, y, c) end
    end
  end end
end

local function cat(img, stage, frame)
  local s = ({0.62, 0.74, 0.85, 0.93, 1.0})[stage + 1]
  local lift = (frame == "happy") and -2 or 0
  local sleeping = frame == "sleep1" or frame == "sleep2"
  local groundY = 30
  local bodyRx, bodyRy = 7.5 * s + 0.5, 7 * s
  local bcx, bcy = 15, groundY - bodyRy + lift
  local hr = 6.4 * s + ({1.8, 1.0, 0.5, 0.2, 0})[stage + 1]
  local hcx, hcy = 15, bcy - bodyRy * 0.62 - hr * 0.62
  if sleeping then
    bodyRx, bodyRy = 9.5 * s + 0.5, 5 * s + 0.5
    bcx, bcy = 16, groundY - bodyRy
    hcx, hcy = bcx - bodyRx * 0.55, groundY - hr * 0.8
  end
  -- layer 1: tail + body
  local back = Image(W, H, ColorMode.RGB)
  local sway = ({ idle=0, blink=0, tail1=1, tail2=-1, sleep1=0, sleep2=0, happy=1.5, sad=-1.5 })[frame]
  local r = 1.1 * s + 0.35
  for i = 0, 20 do
    local t = i / 20
    local x, y
    if sleeping then
      x = bcx + bodyRx * 0.6 - t * bodyRx * 1.3
      y = groundY - 1 - math.sin(t * 3.1) * 1.2
    elseif frame == "sad" then
      x = bcx + bodyRx * 0.7 + t * 6 * s
      y = groundY - 1
    else
      x = bcx + bodyRx * 0.6 + t * 4.5 * s + t * t * sway * 2.2
      y = groundY - 2 - t * t * 13 * s
    end
    ellipse(back, x, y, r, r, C.body)
  end
  ellipse(back, bcx, bcy, bodyRx, bodyRy, C.body)
  if not sleeping then
    ellipse(back, bcx - 2.6 * s, groundY - 1 + lift, 1.8 * s + 0.3, 1.2, C.body)
    ellipse(back, bcx + 2.6 * s, groundY - 1 + lift, 1.8 * s + 0.3, 1.2, C.body)
  end
  stamp(img, back)
  -- layer 2: head + ears
  local head = Image(W, H, ColorMode.RGB)
  local earDrop = (frame == "sad") and 1.5 or 0
  tri(head, hcx - hr*0.98, hcy - hr*0.1 + earDrop, hcx - hr*0.1, hcy - hr*0.7, hcx - hr*0.8, hcy - hr*1.5 + earDrop*1.5, C.body)
  tri(head, hcx + hr*0.98, hcy - hr*0.1 + earDrop, hcx + hr*0.1, hcy - hr*0.7, hcx + hr*0.8, hcy - hr*1.5 + earDrop*1.5, C.body)
  ellipse(head, hcx, hcy, hr, hr * 0.86, C.body)
  stamp(img, head)
  px(img, hcx - hr*0.62, hcy - hr*0.95 + earDrop, C.pink)
  px(img, hcx + hr*0.62, hcy - hr*0.95 + earDrop, C.pink)
  -- face
  local ey = math.floor(hcy + hr * 0.08 + 0.5)
  local ex = hr * 0.45
  local closed = sleeping or frame == "blink"
  for _, sx in ipairs({ -1, 1 }) do
    local cx = math.floor(hcx + sx * ex + 0.5)
    if closed then
      px(img, cx - 1, ey, C.rim); px(img, cx, ey, C.rim)
    elseif frame == "happy" then
      px(img, cx - 1, ey, C.eye); px(img, cx, ey - 1, C.eye); px(img, cx + 1, ey, C.eye)
    else
      px(img, cx - 1, ey - 1, C.eye); px(img, cx, ey - 1, C.white)
      px(img, cx - 1, ey, C.eye); px(img, cx, ey, C.pupil)
    end
  end
  if frame == "sad" then px(img, hcx + ex + 1, ey + 1, C.tear); px(img, hcx + ex + 1, ey + 2, C.tear) end
  px(img, hcx - 0.5, ey + 2, C.pink)
  if frame == "happy" then px(img, hcx - 1.5, ey + 3, C.rim); px(img, hcx + 0.5, ey + 3, C.rim) end
  -- accessories by stage
  if stage >= 2 and not sleeping then
    local sy = math.floor(hcy + hr * 0.86 + 1)
    for x = math.floor(hcx - hr*0.7), math.ceil(hcx + hr*0.7) do px(img, x, sy, C.scarf) end
    px(img, hcx + hr*0.35, sy + 1, C.scarf2); px(img, hcx + hr*0.35, sy + 2, C.scarf)
  end
  if stage >= 3 and not closed and frame ~= "happy" then
    for _, sx in ipairs({ -1, 1 }) do
      local cx = math.floor(hcx + sx * ex + 0.5)
      for x = cx - 2, cx + 1 do px(img, x, ey - 2, C.glass); px(img, x, ey + 1, C.glass) end
      px(img, cx - 2, ey - 1, C.glass); px(img, cx - 2, ey, C.glass); px(img, cx + 1, ey - 1, C.glass); px(img, cx + 1, ey, C.glass)
    end
    px(img, hcx - 0.5, ey - 1, C.glass)
  end
  if stage >= 4 then
    local top = math.floor(hcy - hr * 0.86)
    for x = math.floor(hcx - hr*0.55), math.ceil(hcx + hr*0.55) do px(img, x, top, C.cap); px(img, x, top - 1, C.cap) end
    for x = math.floor(hcx - hr*1.1), math.ceil(hcx + hr*1.1) do px(img, x, top - 2, C.rim) end
    for x = math.floor(hcx - hr*0.7), math.ceil(hcx + hr*0.7) do px(img, x, top - 3, C.rim) end
    local tx = math.ceil(hcx + hr*1.1)
    px(img, hcx, top - 3, C.tassel)
    px(img, tx, top - 1, C.tassel); px(img, tx, top, C.tassel); px(img, tx, top + 1, C.tassel)
  end
  if sleeping then
    local off = frame == "sleep2" and -2 or 0
    local zx, zy = math.floor(hcx + hr + 1), math.floor(hcy - hr - 2 + off)
    for i = 0, 2 do px(img, zx + i, zy, C.z); px(img, zx + 2 - i, zy + i, C.z); px(img, zx + i, zy + 2, C.z) end
  end
end

local spr = Sprite(W, H, ColorMode.RGB)
spr.filename = "cwat.aseprite"
local first = true
for stage = 0, STAGES - 1 do
  for fi, name in ipairs(FRAMES) do
    local frame
    if first then frame = spr.frames[1]; first = false else frame = spr:newEmptyFrame() end
    local cel = spr:newCel(spr.layers[1], frame)
    local img = Image(W, H, ColorMode.RGB)
    cat(img, stage, name)
    cel.image = img
  end
end
for stage = 0, STAGES - 1 do
  local tag = spr:newTag(stage * #FRAMES + 1, (stage + 1) * #FRAMES)
  tag.name = "stage" .. stage
end
local root = app.params["out"] or "brand"
spr:saveAs(root .. "/cwat.aseprite")

-- Logo: head only, 32x32.
local logo = Sprite(W, H, ColorMode.RGB)
local img = Image(W, H, ColorMode.RGB)
local head = Image(W, H, ColorMode.RGB)
local hcx, hcy, hr = 15.5, 18.5, 11
tri(head, hcx - hr*0.98, hcy - hr*0.1, hcx - hr*0.1, hcy - hr*0.7, hcx - hr*0.8, hcy - hr*1.5, C.body)
tri(head, hcx + hr*0.98, hcy - hr*0.1, hcx + hr*0.1, hcy - hr*0.7, hcx + hr*0.8, hcy - hr*1.5, C.body)
ellipse(head, hcx, hcy, hr, hr * 0.84, C.body)
stamp(img, head)
for _, sx in ipairs({ -1, 1 }) do
  local cx = math.floor(hcx + sx * 5 + 0.5)
  for y = 17, 19 do for x = cx - 1, cx + 1 do px(img, x, y, C.eye) end end
  px(img, cx, 17, C.pupil); px(img, cx, 18, C.pupil); px(img, cx, 19, C.pupil)
  px(img, cx - 1, 17, C.white)
end
px(img, 15, 22, C.pink); px(img, 16, 22, C.pink)
px(img, hcx - hr*0.62, hcy - hr*0.95, C.pink); px(img, hcx + hr*0.62, hcy - hr*0.95, C.pink)
logo:newCel(logo.layers[1], logo.frames[1]).image = img
logo:saveAs(root .. "/logo.aseprite")
