# Frequently asked questions

Short answers to what people ask most. The [Quick Start](QUICKSTART.md) is the five-step
path from install to a saved fix, and the [Read me](README.md) is the full reference; each
answer here points to the part that has more.

## Getting started

**Do I have to install it?**
No. Unpack the package from the
[Releases page](https://github.com/staticnation/WraithguardToolkit/releases) anywhere you can
write to, and run `wraithguard-toolkit` (`wraithguard-toolkit.exe` on Windows). There is
nothing else to install. See [Getting it](README.md#getting-it) for the package for each
system.

**Which package do I take?**
Windows 10 or later: the `.zip`, or the `-webview2.zip` if the program won't open because
the WebView2 runtime is missing (removed with Edge, LTSC or a stripped install). macOS:
`macos-arm64` for Apple Silicon, `macos-x86_64` for Intel. Linux and the Steam Deck: the
`.AppImage` (the plain `.tar.gz` needs the system's WebKitGTK 4.1).

**macOS says it can't open the program.**
It is unsigned. Right-click it and choose Open the first time, or run
`xattr -dr com.apple.quarantine wraithguard-toolkit`.

**How do I run it on the Steam Deck?**
Use the AppImage from Desktop Mode: make it executable, then run it. To start it from Game
Mode, add it to Steam as a non-Steam game.

**Where does it keep its settings?**
Beside the program: the settings file, the scan cache and the Editor's patch journal. Keep
the program in a folder you can write to.

**I'm coming from 4.x.**
5.0 is a single Rust program and the Python app is retired. Your settings file carries over.
A patch queue left by the 4.x Editor does not, so build it into a patch with 4.x before you
upgrade. If you installed 4.x with pip, run `pip uninstall wraithguard-toolkit`, or its
`wraithguard` launcher stays on your PATH and runs instead of this one.

**Do I need a MOMW (Modding-OpenMW.com) list?**
No. With a curated list, the program places only your additions and never moves the list.
Without one, the plugins you choose are placed among the rest the same way, and **Plain
mlox** sorts the whole content list by the mlox rules alone. An MO2 or `Morrowind.ini`
install is always sorted that way.

## Setup

**What goes in Setup?**
Every path the program runs on: your `openmw.cfg` (**Find** looks where OpenMW keeps it),
the mlox rule files, and, for a MOMW list, your `momw-customizations.toml`,
`plugin-order.yml` and the list name. Each field is checked as you type. See
[First start: Setup](README.md#first-start-setup).

**A field is marked. What do I do?**
Each mark names what is wrong and what to do about it: a missing data folder, a TOML that
doesn't parse, a rule file that isn't there. Fix what is marked, then **Save and load**.

**It won't finish loading.**
Setup opens by itself after a start that never finished loading, so you can't be locked out.
Check what is marked, **Save**, and use **Restart**.

**Where do I get `mlox_base.txt` and `plugin-order.yml`?**
On the Load order page: **Update rules**, **Update plugin-order.yml** and **Fetch data
paths**. Each download must parse before it replaces anything, and the old file is kept as a
`.bak`.

**What are plugin-order.yml and the list name for?**
They tell the sort which plugins belong to your curated list (`total-overhaul`,
`expanded-vanilla` ...), so it keeps those out of the sort and moves only your true
additions.

**I use Mod Organizer 2.**
Choose the MO2 install in Setup (**MO2...**), not an `openmw.cfg`. MO2 keeps its order in the
profile's `loadorder.txt` and `Morrowind.ini`, and a cfg MO2 regenerates is overwritten the
next time OpenMW runs from MO2.

## The Load order page

**What does the sort do?**
It runs as the page opens, on what Setup names. In a curated list the `content=` order
already in `openmw.cfg` is frozen; the page works out only where your additions belong,
relative to that list and to each other. See [Load order](README.md#load-order).

**Why is a plugin where it is?**
Select it and click **Why here?** (or double-click it). It says whether the plugin is on the
curated list or yours, which plugin it was placed right after or before, every rule that
names it, its masters, and any rules refused for it.

**When do I tick Sort data paths?**
When your mods add asset folders. The folders they add are then placed in the `data=` order
too.

**What do the warnings mean?**
They are filtered by kind. The ones people ask about:

- **Masters**: a master is missing (installed but not enabled, or not found), or loads after
  the plugin that needs it.
- **Master sizes**: the installed master isn't the version the plugin was built against.
  A size of 0 usually means a failed tes3cmd sync.
- **Stale merges**: a generated file such as `delta-merged.omwaddon` or `S3LightFixes.esp`
  is older than the plugins it merged. Run the Configurator again.
- **Drift**: your base order no longer matches the curated list's.
- **Rules not applied**: ordering rules that contradict each other or the frozen list.

**What is the difference between exporting the TOML and writing openmw.cfg?**
**Export** writes the corrected order into your `customizations.toml`, with a timestamped
backup first. That is the durable fix: run MOMW Configurator on the TOML again, and your
additions sort into place on every rebuild. `openmw.cfg` is changed only with **Write
openmw.cfg** ticked. **Dry run** writes nothing at all.

**I added a mod and can't see its land on the map.**
Two things have to be true: the mod's data folder must be in the lists (drop the folder, not
only the plugin), and the map must have loaded the lists. From 5.0.9 the map reloads from the
Load order page's lists when you leave the page with changes it hasn't loaded, and says so;
nothing is written until you Export. On older builds the map read `openmw.cfg` on disk, so
you had to Export with **Write openmw.cfg** ticked and restart.

**I dropped a folder in, exported, restarted, and it was gone.**
That was a bug before 5.0.9: a folder dropped after the sort reached `openmw.cfg` but not the
TOML, so the next rebuild lost it. It is now written into the TOML as an insert like any
other. If your TOML predates 5.0.9, drop the folder again and Export.

**The numbers in Setup and the number of plugins loaded differ.**
Setup counts every `content=` line, and that includes `.omwscripts` files, which aren't
merged as plugins. A plugin whose data folder is missing from the lists can't be found
either. The **Report** page lists anything that couldn't be read, and the **Masters** and
**Data paths** warnings name the plugins and folders.

**I exported something I didn't want. How do I go back?**
Three ways: the timestamped `.bak` beside the file; **Snapshots**, which keeps the order on
the page by name (one before each sort and after each export that writes, the last ten, with
**Compare** and **Restore**); and **Tools, Backups** for the copies the program and tes3cmd
took.

**mlox has no rule for two of my plugins.**
Use **Rule maker...** to write one. It is checked as you write, and **Append rule** refuses a
rule with an error, because mlox silently drops a rule it can't read. See
[Writing mlox rules](MLOX_RULES.md).

## The Cell Preview

**Does the Preview change my plugins?**
No. It changes only what you see.

**How do I move around?**
Right mouse button orbits, WASD flies, and **Tab** goes round the three cameras (orbit, fly,
first person at a person's eye height). **Cell map** picks another cell, the arrows at the
view's edges step one cell over, and **Shift+click** a door goes through it. Click an object
to see what it is and which plugin placed it.

**It runs slowly.**
Open the Scene group: **Occlusion culling** is on by default, and **Light GPU** is for a weak
or built-in GPU (a smaller reflection, less multisampling, distant objects half as far).
Lower the draw distance, or turn off grass or shadows. The **Report** page's Performance part
says where a frame's time goes.

**Something is missing or floating in a cell.**
Use **Review a mod**: highlight one mod's part of the loaded cells, or leave it out to see
what it changed, deleted or moved, and check for floating or buried objects, duplicates and
missing files.

**Does the Preview run Lua mods and scripts?**
**Scripts** runs the scene's MWScript and OpenMW Lua against a game state you control. Point
it at your install's OpenMW folder in Setup (or **OpenMW folder...** in Scripts) so it can use
OpenMW's LuaJIT and built-in scripts.

## Conflicts

**What do the colors mean?**
Each cell of a record is colored by what that plugin does: master, identical, an override that
wins, a conflict that wins or loses.

**How do I resolve a conflict?**
Open the record, then **Add record to patch**, **Take field** from the plugin you want, or
**Define value...**. Everything queued goes to the Editor's patch; **Build patch** writes one
new plugin, which you load last. That leaves your mods as they are; only **Edit a plugin**
in the Editor writes into an existing plugin.

**What do the circle, check and loop marks mean?**
A circle is not reviewed, a check is reviewed, and a loop means another plugin or folder came
to touch it since you reviewed it.

**Merge Lands or Merge objects?**
Merge Lands combines the terrain edits of every mod that reshapes a cell into one plugin.
Merge objects does the same for the records two or more plugins change (TES3Merge's merge,
ported). Both write a new plugin loaded last. See [Tools](README.md#tools).

## Troubleshooting tools

**OpenMW says a master is missing.**
**Tools, Remove / rename master** removes it (references renumbered, with a dry run first) or
points it at the file that replaced it. The original is kept once as `.premaster.bak`, and the
plugin keeps its date, so in a Morrowind.ini setup it keeps its place in the load order.

**Will my save load with this order?**
**Tools, Save Check** lists the content files a save needs that the order lacks, and shows
the space each mod takes in it. For a Morrowind save it also names the scripts the game will
run wrong: one that died with an error and was saved dead, and one changed in its plugin since
the save (the game runs it with the save's code size and local counts).

**The game doesn't report a problem, but something is wrong.**
Run **Lint**: the evil GMSTs, the interior fog bug, new interiors with no path grid, blank
headers, Tribunal and Bloodmoon calls without the master, and `.omwscripts` twins left out.

**A quest won't advance.**
**Journal** lists every stage in index order with the scripts and responses that set it, and a
graph that shows a stage nothing sets.

**A mesh looks wrong.**
**Check meshes** reads the winning copy of every mesh for faults exporters write. Mendable
ones have a repair that is proven to keep the mesh the same; repaired copies go into a folder
of their own, which you add last.

**A Lua mod doesn't work.**
**Lua mods** runs each one on its own and sorts what it said into what you can act on:
another mod needed, a plugin not loaded, the mod's own fault.

**Something is taking a long time.**
**Jobs** lists the long jobs running, with Cancel for the ones that can be cancelled and Open
folder for what one wrote.

## Safety and support

**Does it modify my mods?**
Only when you choose. Nothing is written until you Export, Build a patch, Keep, or press a
Tool's write button. Patches, Merged Lands, Merged Objects and the Land view's edits are new
plugins. A plugin of yours is written in place only when you pick it under **Edit a plugin**
in the Editor (**Build patch** then writes into it, and keeps the original once as
`name.preedit.bak`), or run tes3cmd or **Remove / rename master** on it from the Tools page,
each with a backup first. See [Safety](README.md#safety).

**Where are the backups?**
Beside the file they copy: timestamped for the cfg and the TOML, once for a plugin
(`.premaster.bak`, `.preedit.bak`, `.premerge.bak`, `.preclean.bak`, `.precustom.bak`,
`.masterfix.bak`). See [Where files live](README.md#where-files-live).

**Will the MOMW team help with my additions?**
No. The MOMW team doesn't support customizations. This program helps you place and inspect
them; it can't promise they're conflict-free.

**Can I use it without the window?**
Yes. The package's `wraithguard` command does the sort and the scans. Leave out
`--emit-toml` to preview the plan and write nothing. See
[The command line](README.md#the-command-line).

**I found a bug.**
Open an issue on the
[project's GitHub page](https://github.com/staticnation/WraithguardToolkit/issues) with what
you did, what you expected, and the Messages panel's text (its **Copy** button copies it).
