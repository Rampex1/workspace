# config

The terminal setup that still runs alongside the Workspace app: Neovim (LazyVim), Ghostty as the plain terminal, and nightsky. Moved here from the workflow repo; the old Rex, Herdr and tmux setups stay archived there.

| Folder      | Goes to |
| ----------- | ------- |
| `nvim/`     | `~/.config/nvim/` |
| `ghostty/`  | `~/.config/ghostty/` |
| `nightsky/` | `~/.local/bin/nightsky` (symlink), plus a Claude Code Stop hook |

## Install

```sh
xcode-select --install   # git + C compiler (treesitter)
brew install neovim node ripgrep fd lazygit
brew install --cask ghostty

# from this folder
cp -R ghostty nvim ~/.config/
mkdir -p ~/.local/bin && ln -sf "$PWD/nightsky/nightsky" ~/.local/bin/nightsky   # symlink: edits here apply right away
```

For nightsky's list of finished Claude sessions, add this to the `hooks` of the `Stop` entry in `~/.claude/settings.json`:

```json
{ "type": "command", "command": "\"$HOME/.local/bin/nightsky\" --notify 2>/dev/null || true", "timeout": 5 }
```

Open `nvim` once and lazy.nvim installs the plugins pinned in `lazy-lock.json`. To pull changes back from this machine: `rsync -a --delete --exclude .DS_Store ~/.config/nvim/ nvim/`

## Neovim setup

Extras (`:LazyExtras`): mini-files, json, typescript, mini-animate. Options: no relative numbers, no swapfile, root = cwd, no auto comment continuation, no signature-help popup.

`lua/config/keymaps.lua`: Ctrl-h/j/k/l move between splits, and past the last split asked Rex or Herdr to move to the next pane (harmless now that the Workspace app replaced them).

**Ghostty**: reload config with `cmd+shift+,`.

Code files open in nvim in a new Ghostty window (it closes when you quit nvim): clicking a file in Finder or a link to one runs `Ghostty nvim.app`, which runs `ghostty/nvim-open`. Set up:

```sh
# from this folder
app=~/Applications/"Ghostty nvim.app"
osacompile -o "$app" ghostty/nvim-open.applescript
/usr/libexec/PlistBuddy -c "Add :CFBundleIdentifier string local.ghostty-nvim" "$app/Contents/Info.plist"
cp /Applications/Ghostty.app/Contents/Resources/Ghostty.icns "$app/Contents/Resources/applet.icns"
codesign --force --deep --sign - "$app"   # editing Info.plist breaks the signature
/System/Library/Frameworks/CoreServices.framework/Frameworks/LaunchServices.framework/Support/lsregister -f "$app"
brew install duti
for e in md markdown ts tsx js jsx mjs py lua swift toml yaml yml json sh zsh bash css scss go rs c h cpp hpp java kt rb sql vue svelte; do
  duti -s local.ghostty-nvim .$e all
done
```

Markdown may need its content type set too: `duti -s local.ghostty-nvim "$(mdls -raw -name kMDItemContentType some.md)" all`.

## nightsky

An idle-tab screensaver that holds the keyboard while you're away. Run `nightsky` in a pane you're leaving: a clock, the date and tonight's moon phase over a night scene, with twinkling stars and the odd shooting star.

- `nightsky` picks a scene at random; `nightsky 1`, `2` or `3` picks one (the names work too):
  1. `lake`: a moonlit lake under the Milky Way; the moon shows tonight's real phase.
  2. `aurora`: northern lights over a snowy pine forest.
  3. `seattle`: the city across Elliott Bay, with the Space Needle, Mount Rainier, a ferry and the Stripe office with its wordmark on the roof. Windows go dark as the night wears on.
- **Only `q` quits.** Other keys, Ctrl-C/Z/\, Esc and pastes do nothing. With Caps Lock on, `q` types `Q`, so turn it off first.
- **Keys are held system-wide while its tab is in front:** only `q`, Ctrl-S `h` and Ctrl-S `l` (Rex's previous and next tab) get through, so Cmd-Tab, Spotlight, Mission Control and Rex's shortcuts do nothing. Give Rex Server Accessibility (System Settings › Privacy & Security › Accessibility) for this: it, not Rex.app, runs the shells, from `~/Library/Application Support/com.superlogical.rex/RexServer`; without it only macOS's own shortcuts (Cmd-Tab, Spotlight, Mission Control, spaces) are off, and nightsky says so under the date. Move to another tab (Ctrl-S `h`/`l`) or click another session and your keys work again; come back and they're held. Rex tells nightsky when its tab gains or loses focus. The mouse and trackpad still work, so for a real lock use the lock screen (Touch ID or the menu). macOS keeps those shortcuts off after a process ends, so they're listed in `~/.cache/nightsky-hotkeys` and the next run turns them back on if nightsky was killed.
- **Finished sessions:** the Stop hook (`nightsky --notify`) logs each Claude Code session that finishes to `~/.cache/nightsky-events`. Sessions in the same Rex tab that finish while nightsky runs are listed under the date, and a shooting star marks each one.
- **Needs:** `python3` (standard library only) and a terminal with 24-bit colour. The Seattle city is drawn with Unicode octants (2×4 block characters), which Rex draws itself. Before relying on another terminal, check that `python3 -c 'print("".join(map(chr, range(0x1CD00, 0x1CD40))))'` prints block shapes.
- **Changing it:** `./nightsky --check` renders every scene at several sizes and tests the quit key. `preview.py` (needs Pillow) saves a frame as a PNG, drawn the way the terminal draws it, so you can see a change; `preview.py nightsky hash`, run before and after, tells you whether any frame changed.
