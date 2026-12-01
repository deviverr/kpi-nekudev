-- Cat reward items: one overlay sheet per item with the same layout as cwat.aseprite (8 frames x 5 stages, 32x32).
-- Run: aseprite -b --script-param out=brand --script brand/scripts/items.lua
local W, H = 32, 32
local FRAMES = { "idle", "blink", "tail1", "tail2", "sleep1", "sleep2", "happy", "sad" }
local function col(r, g, b) return Color{ r = r, g = g, b = b } end
local C = {
  red = col(214, 72, 64), yellow = col(240, 181, 74), gold = col(232, 190, 70), goldD = col(176, 128, 30),
  blue = col(90, 140, 230), blueD = col(52, 88, 170), pink = col(232, 138, 170), white = col(245, 240, 230),
  green = col(96, 180, 110), purple = col(132, 92, 200), purpleD = col(86, 58, 140), grey = col(70, 74, 86),
  glass = col(170, 200, 230), knit = col(62, 160, 150), knitD = col(38, 110, 104),
}
local function px(img, x, y, c)
  x, y = math.floor(x + 0.5), math.floor(y + 0.5)
  if x >= 0 and x < W and y >= 0 and y < H then img:drawPixel(x, y, c) end
end
local function hline(img, x0, x1, y, c) for x = math.floor(x0 + 0.5), math.floor(x1 + 0.5) do px(img, x, y, c) end end

-- Same head geometry as brand/scripts/cwat.lua (keep in sync).
local function geom(stage, frame)
  local s = ({0.62, 0.74, 0.85, 0.93, 1.0})[stage + 1]
  local lift = (frame == "happy") and -2 or 0
  local sleeping = frame == "sleep1" or frame == "sleep2"
  local groundY = 30
  local bodyRx, bodyRy = 7.5 * s + 0.5, 7 * s
  local bcy = groundY - bodyRy + lift
  local hr = 6.4 * s + ({1.8, 1.0, 0.5, 0.2, 0})[stage + 1]
  local hcx, hcy = 15, bcy - bodyRy * 0.62 - hr * 0.62
  if sleeping then
    bodyRx, bodyRy = 9.5 * s + 0.5, 5 * s + 0.5
    local bcx = 16
    hcx, hcy = bcx - bodyRx * 0.55, groundY - hr * 0.8
  end
  local earDrop = (frame == "sad") and 1.5 or 0
  return { hcx = hcx, hcy = hcy, hr = hr, top = hcy - hr * 0.86, earTop = hcy - hr * 1.5 + earDrop,
           ey = math.floor(hcy + hr * 0.08 + 0.5), ex = hr * 0.45, neck = math.floor(hcy + hr * 0.86 + 1),
           sleeping = sleeping, closed = sleeping or frame == "blink" }
end

local ITEMS = {}
ITEMS["party-hat"] = function(img, g)
  local bx, by = g.hcx + g.hr * 0.25, g.top - 1
  for i = 0, 5 do hline(img, bx - 2.5 + i * 0.45, bx + 2.5 - i * 0.45, by - i, (i % 2 == 0) and C.red or C.yellow) end
  px(img, bx, by - 6, C.white)
end
ITEMS["crown"] = function(img, g)
  local y = math.floor(g.top - 1)
  hline(img, g.hcx - g.hr * 0.55, g.hcx + g.hr * 0.55, y, C.goldD)
  hline(img, g.hcx - g.hr * 0.55, g.hcx + g.hr * 0.55, y - 1, C.gold)
  for _, dx in ipairs({ -0.55, 0, 0.55 }) do px(img, g.hcx + g.hr * dx, y - 2, C.gold); px(img, g.hcx + g.hr * dx, y - 3, C.gold) end
  px(img, g.hcx, y - 1, C.red)
end
ITEMS["headphones"] = function(img, g)
  local y = math.floor(g.top - 1)
  hline(img, g.hcx - g.hr * 0.7, g.hcx + g.hr * 0.7, y, C.grey)
  for _, sx in ipairs({ -1, 1 }) do
    local x = g.hcx + sx * (g.hr + 0.5)
    for dy = 0, math.floor(g.hr * 0.8) do px(img, g.hcx + sx * g.hr * 0.75, y + dy * 0.6, C.grey) end
    for dy = -1, 1 do px(img, x, g.hcy + dy, C.red); px(img, x - sx, g.hcy + dy, C.red) end
  end
end
ITEMS["bow-tie"] = function(img, g)
  if g.sleeping then return end
  local y, x = g.neck + 1, g.hcx
  px(img, x, y, C.red)
  for d = 1, 2 do px(img, x - d, y, C.red); px(img, x + d, y, C.red); px(img, x - d, y - 1, C.red); px(img, x + d, y + 1, C.red); px(img, x - d, y + 1, C.red); px(img, x + d, y - 1, C.red) end
end
ITEMS["flower"] = function(img, g)
  local x, y = g.hcx - g.hr * 0.75, g.top + 1
  px(img, x, y, C.yellow)
  px(img, x - 1, y, C.pink); px(img, x + 1, y, C.pink); px(img, x, y - 1, C.pink); px(img, x, y + 1, C.pink)
end
ITEMS["beanie"] = function(img, g)
  local y = math.floor(g.top)
  hline(img, g.hcx - g.hr * 0.95, g.hcx + g.hr * 0.95, y, C.knitD)
  for i = 1, 3 do hline(img, g.hcx - g.hr * (0.85 - i * 0.12), g.hcx + g.hr * (0.85 - i * 0.12), y - i, C.knit) end
  px(img, g.hcx, y - 4, C.white); px(img, g.hcx - 1, y - 4, C.white)
end
ITEMS["wizard-hat"] = function(img, g)
  local y = math.floor(g.top - 1)
  hline(img, g.hcx - g.hr * 1.0, g.hcx + g.hr * 1.0, y, C.purpleD)
  for i = 1, 6 do hline(img, g.hcx - g.hr * 0.6 + i * 0.55 + i * 0.15, g.hcx + g.hr * 0.6 - i * 0.55 + i * 0.15, y - i, C.purple) end
  px(img, g.hcx - 1, y - 2, C.yellow)
end
ITEMS["glasses-round"] = function(img, g)
  if g.closed then return end
  for _, sx in ipairs({ -1, 1 }) do
    local cx = math.floor(g.hcx + sx * g.ex + 0.5)
    for _, d in ipairs({ { -2, -1 }, { -2, 0 }, { 1, -1 }, { 1, 0 }, { -1, -2 }, { 0, -2 }, { -1, 1 }, { 0, 1 } }) do px(img, cx + d[1], g.ey + d[2], C.glass) end
  end
  px(img, g.hcx - 0.5, g.ey - 1, C.glass)
end

local root = app.params["out"] or "brand"
for name, draw in pairs(ITEMS) do
  local spr = Sprite(W, H, ColorMode.RGB)
  local first = true
  for stage = 0, 4 do
    for _, f in ipairs(FRAMES) do
      local frame
      if first then frame = spr.frames[1]; first = false else frame = spr:newEmptyFrame() end
      local img = Image(W, H, ColorMode.RGB)
      draw(img, geom(stage, f))
      spr:newCel(spr.layers[1], frame).image = img
    end
  end
  spr:saveAs(root .. "/items/" .. name .. ".aseprite")
  spr:close()
end
