-- Minuit BiS Export
-- Reads the stats of every raid item listed in ItemIDs.lua from the game client and saves them in
-- WTF\Account\<ACCOUNT>\SavedVariables\MinuitBisExport.lua when you log out or /reload.
-- That file is then uploaded to the website's GitHub repository (imports/MinuitBisExport.lua).

local ADDON = "MinuitBisExport"
local BATCH = 20          -- items requested per step
local STEP_DELAY = 0.25   -- seconds between steps
local MAX_TRIES = 8       -- retries for items the server hasn't sent yet

local tip = CreateFrame("GameTooltip", "MinuitBisExportTip", nil, "GameTooltipTemplate")
tip:SetOwner(WorldFrame, "ANCHOR_NONE")

local function say(msg) DEFAULT_CHAT_FRAME:AddMessage("|cffe8b64c[BiS Export]|r " .. msg) end

local GetInfo = (C_Item and C_Item.GetItemInfo) or GetItemInfo
local GetStats = (C_Item and C_Item.GetItemStats) or GetItemStats
local IsCached = function(id)
    if C_Item and C_Item.IsItemDataCachedByID then return C_Item.IsItemDataCachedByID(id) end
    return GetInfo(id) ~= nil
end
local Request = function(id)
    if C_Item and C_Item.RequestLoadItemDataByID then C_Item.RequestLoadItemDataByID(id) else GetInfo(id) end
end

local function tooltipLines(id)
    tip:ClearLines()
    tip:SetOwner(WorldFrame, "ANCHOR_NONE")
    tip:SetHyperlink("item:" .. id)
    local lines = {}
    for i = 1, tip:NumLines() do
        local left = _G["MinuitBisExportTipTextLeft" .. i]
        local right = _G["MinuitBisExportTipTextRight" .. i]
        local l = left and left:GetText()
        local r = right and right:IsShown() and right:GetText()
        -- Skip lines added by other addons (owner names, icons, colours): keep only plain item text
        if l and l ~= "" and not l:find("|A:", 1, true) and not l:find("|T", 1, true) and not l:find("|c", 1, true) then
            lines[#lines + 1] = (r and r ~= "") and (l .. "\t" .. r) or l
        end
    end
    return lines
end

local function record(id)
    local name, link, quality, ilvl, reqLevel, _, _, _, equipLoc, icon, _, classID, subclassID = GetInfo(id)
    if not name then return false end
    local stats = {}
    local ok, s = pcall(GetStats, link or ("item:" .. id))
    if ok and type(s) == "table" then
        for k, v in pairs(s) do stats[k] = v end
    end
    MinuitBisExportDB.items[id] = {
        name = name, quality = quality, ilvl = ilvl, reqLevel = reqLevel, equipLoc = equipLoc,
        classID = classID, subclassID = subclassID, icon = icon, stats = stats, tooltip = tooltipLines(id),
    }
    return true
end

local queue, tries, running, done, total = {}, {}, false, 0, 0

local function step()
    local n = 0
    local i = 1
    while i <= #queue and n < BATCH do
        local id = queue[i]
        if IsCached(id) and record(id) then
            table.remove(queue, i)
            done = done + 1
        else
            tries[id] = (tries[id] or 0) + 1
            if tries[id] > MAX_TRIES then
                table.remove(queue, i)
                MinuitBisExportDB.missing[#MinuitBisExportDB.missing + 1] = id
            else
                Request(id)
                i = i + 1
            end
        end
        n = n + 1
    end
    if #queue > 0 then
        if done % 40 == 0 then say(string.format("%d / %d ...", done, total)) end
        C_Timer.After(STEP_DELAY, step)
    else
        running = false
        MinuitBisExportDB.finishedAt = time()
        say(string.format("Done: %d items saved, %d not found. Log out (or type /reload) to write the file, then upload it.", done, #MinuitBisExportDB.missing))
    end
end

local function start()
    if running then say("Already running...") return end
    MinuitBisExportDB = { version = 1, locale = GetLocale(), startedAt = time(), items = {}, missing = {} }
    queue, tries, done = {}, {}, 0
    for _, id in ipairs(MinuitBisExport_IDS or {}) do
        queue[#queue + 1] = id
        Request(id)
    end
    total = #queue
    running = true
    say(string.format("Reading %d items, please wait (about a minute)...", total))
    C_Timer.After(1, step)
end

SLASH_MINUITBISEXPORT1 = "/bisexport"
SlashCmdList.MINUITBISEXPORT = start
