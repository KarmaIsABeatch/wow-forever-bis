-- Minuit BiS Export
--
-- Runs by itself a few seconds after every login (or by hand with /bisexport):
--   1. reads the raid loot lists from AtlasLoot Forever Edition if it is installed
--      (kept up to date by the CurseForge app), else uses the built-in list in ItemIDs.lua,
--      plus the items of the website's BiS lists (BisIDs.lua);
--   2. asks the game client for the stats of every item in those lists;
--   3. saves everything in WTF\Account\<ACCOUNT>\SavedVariables\MinuitBisExport.lua
--      (written by the game when you log out or /reload).
-- The Minuit uploader (or an officer) then sends that file to the website's GitHub repository.
-- Nothing personal is saved: no character, account or realm name.

local BATCH = 20          -- items requested per step
local STEP_DELAY = 0.3    -- seconds between steps
local MAX_TRIES = 10      -- retries for items the server hasn't sent yet
local LOGIN_DELAY = 20    -- seconds to wait after login before the automatic scan

local tip = CreateFrame("GameTooltip", "MinuitBisExportTip", nil, "GameTooltipTemplate")
tip:SetOwner(WorldFrame, "ANCHOR_NONE")

local function say(msg) DEFAULT_CHAT_FRAME:AddMessage("|cffe8b64c[BiS Export]|r " .. msg) end

local TEXT = GetLocale() == "frFR" and {
    running = "Déjà en cours...",
    reading = "Lecture de %d objets (%s), patientez...",
    atlas = "listes AtlasLoot",
    builtin = "liste intégrée",
    updated = "Données des objets de raid à jour (%d objets). Elles partent sur le site après votre déconnexion.",
    done = "Terminé : %d objets enregistrés, %d introuvables. Déconnectez-vous (ou /reload) pour écrire le fichier.",
} or {
    running = "Already running...",
    reading = "Reading %d items (%s), please wait...",
    atlas = "AtlasLoot lists",
    builtin = "built-in list",
    updated = "Raid item data updated (%d items). It goes online after you log out.",
    done = "Done: %d items saved, %d not found. Log out (or /reload) to write the file.",
}

local GetInfo = (C_Item and C_Item.GetItemInfo) or GetItemInfo
local GetStats = (C_Item and C_Item.GetItemStats) or GetItemStats
local function IsCached(id)
    if C_Item and C_Item.IsItemDataCachedByID then return C_Item.IsItemDataCachedByID(id) end
    return GetInfo(id) ~= nil
end
local function Request(id)
    if C_Item and C_Item.RequestLoadItemDataByID then C_Item.RequestLoadItemDataByID(id) else GetInfo(id) end
end

-- Tooltip lines the website reads (English and French clients). Every other line is dropped,
-- so text other addons add to tooltips (character names, notes, icons) is never exported.
local KEEP_PREFIX = {
    "Equip:", "Use:", "Chance on hit:", "Classes", "Unique",
    "Équipé", "Utiliser", "Chances quand vous touchez",
}
local function wanted(l)
    if l:find("|", 1, true) then return false end -- colour, icon, link or name codes
    for _, p in ipairs(KEEP_PREFIX) do
        if l:sub(1, #p) == p then return true end
    end
    return l:find("Speed %d") ~= nil or l:find("Vitesse %d") ~= nil -- weapon speed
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
        if l and r and r ~= "" then l = l .. "\t" .. r end
        if l and l ~= "" and wanted(l) then lines[#lines + 1] = l end
    end
    return lines
end

-- Raid loot lists: AtlasLoot Forever Edition when available, else ItemIDs.lua; plus the BiS list items.
local function collect()
    local ids, seen = {}, {}
    local function add(id)
        if type(id) == "number" and id > 0 and not seen[id] then
            seen[id] = true
            ids[#ids + 1] = id
        end
    end
    local loot = nil
    local FJ = _G.AtlasLootForeverJournal
    if type(FJ) == "table" and type(FJ.RAIDS) == "table" and type(FJ.RAID_LOOT) == "table" then
        loot = { source = "AtlasLoot", raids = {}, tier1 = {} }
        for _, raid in ipairs(FJ.RAIDS) do
            local r = { name = raid.name, size = raid.size, bosses = {} }
            local raidLoot = FJ.RAID_LOOT[raid.name] or {}
            for _, bossName in ipairs(raid.bosses or {}) do
                local b = { name = bossName, items = {} }
                for _, e in ipairs(raidLoot[bossName] or {}) do
                    if type(e) == "table" and type(e[1]) == "number" then
                        b.items[#b.items + 1] = { e[1], tostring(e[2] or ""), tostring(e[3] or ""), tonumber(e[4]) or 4 }
                        add(e[1])
                    end
                end
                r.bosses[#r.bosses + 1] = b
            end
            loot.raids[#loot.raids + 1] = r
        end
        local T1 = _G.AtlasLootForeverJournalTier1
        if type(T1) == "table" then
            for _, set in ipairs(T1) do
                if type(set) == "table" and type(set.raid) == "table" then
                    local pieces = {}
                    for i, id in ipairs(set.raid) do
                        pieces[i] = id
                        add(id)
                    end
                    loot.tier1[#loot.tier1 + 1] = { class = set.class, raid = pieces }
                end
            end
        end
    end
    for _, id in ipairs(MinuitBisExport_IDS or {}) do add(id) end
    for _, id in ipairs(MinuitBisExport_BIS_IDS or {}) do add(id) end
    return ids, loot
end

local function record(db, id)
    local name, link, quality, ilvl, reqLevel, _, _, _, equipLoc, icon, _, classID, subclassID = GetInfo(id)
    if not name then return false end
    local stats = {}
    local ok, s = pcall(GetStats, link or ("item:" .. id))
    if ok and type(s) == "table" then
        for k, v in pairs(s) do stats[k] = v end
    end
    db.items[id] = {
        name = name, quality = quality, ilvl = ilvl, reqLevel = reqLevel, equipLoc = equipLoc,
        classID = classID, subclassID = subclassID, icon = icon, stats = stats, tooltip = tooltipLines(id),
    }
    return true
end

local running = false

local function scan(quiet)
    if running then
        if not quiet then say(TEXT.running) end
        return
    end
    running = true
    local ids, loot = collect()
    -- Keep items from the previous scan: an interrupted scan never loses data
    local previous = type(MinuitBisExportDB) == "table" and type(MinuitBisExportDB.items) == "table" and MinuitBisExportDB.items or {}
    local db = { version = 2, locale = GetLocale(), startedAt = time(), scanning = true, items = previous, missing = {}, loot = loot }
    MinuitBisExportDB = db

    local queue, tries, done = {}, {}, 0
    for _, id in ipairs(ids) do
        queue[#queue + 1] = id
        Request(id)
    end
    local total = #queue
    if not quiet then say(string.format(TEXT.reading, total, loot and TEXT.atlas or TEXT.builtin)) end

    local function step()
        local n, i = 0, 1
        while i <= #queue and n < BATCH do
            local id = queue[i]
            if IsCached(id) and record(db, id) then
                table.remove(queue, i)
                done = done + 1
            else
                tries[id] = (tries[id] or 0) + 1
                if tries[id] > MAX_TRIES then
                    table.remove(queue, i)
                    db.missing[#db.missing + 1] = id
                else
                    Request(id)
                    i = i + 1
                end
            end
            n = n + 1
        end
        if #queue > 0 then
            C_Timer.After(STEP_DELAY, step)
        else
            running = false
            db.scanning = nil
            db.finishedAt = time()
            if quiet then
                say(string.format(TEXT.updated, done))
            else
                say(string.format(TEXT.done, done, #db.missing))
            end
        end
    end
    C_Timer.After(1, step)
end

local f = CreateFrame("Frame")
f:RegisterEvent("PLAYER_LOGIN")
f:SetScript("OnEvent", function()
    C_Timer.After(LOGIN_DELAY, function() scan(true) end)
end)

SLASH_MINUITBISEXPORT1 = "/bisexport"
SlashCmdList.MINUITBISEXPORT = function() scan(false) end
