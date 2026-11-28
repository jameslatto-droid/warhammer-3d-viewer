# Packaging tools

Build and validate in an isolated checkout. Install the pinned Windows runtime
dependencies with `npm ci --omit=dev` under Node 22 in a separate copy of
`tools/portable-deps`. Build the launcher from `portable-assets/windows/Launcher.cs`
using the Windows .NET Framework C# compiler, targeting a Windows application
and referencing `System.Windows.Forms.dll`. Supply a verified Windows Node
runtime directory and that launcher executable. Review and update
`THIRD-PARTY-NOTICES.txt` whenever dependencies change:

```
node tools/package-win.mjs <built-dist> <node-runtime-dir> <runtime-node_modules> <launcher.exe> <output.zip>
```

The packager refuses to overwrite an existing ZIP, rejects links and sensitive
file types, and includes only the explicitly selected build, runtime,
dependencies and portable files. Inspect and test the resulting extracted ZIP;
do not use an existing installation or personal data as a packaging input.
macOS packaging is not validated for Warhammer Workbench.
