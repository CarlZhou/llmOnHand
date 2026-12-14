# Editor connections

In the web or desktop client, open the chat tools menu, select the editor, and follow its setup dialog. Make sure you trust the editor plugin and review the permissions before connecting. Editor tools can read projects, modify files, or run code. Your selected model provider may receive the results.

## Unity

Install [MCP for Unity](https://github.com/CoplayDev/unity-mcp) using Unity Package Manager. In **Window → MCP for Unity**, choose HTTP, start the server and match its port in llmOnHand.

## Unreal Engine

Enable Unreal MCP and the toolsets you need in **Edit → Plugins**. Restart the editor. Under **Editor Preferences → General → Model Context Protocol**, start the server. Set the project and port in llmOnHand.

## Godot

Install [Godot MCP Native](https://github.com/yurineko73/Godot-MCP-Native) and enable it in **Project Settings → Plugins**. Start HTTP in the MCP tab and enter the same port in llmOnHand.

## Figma

In the Figma desktop app, open the design in Dev Mode. Enable the desktop MCP server, then use the port shown by Figma in llmOnHand.

## Roblox Studio

Enable the Studio MCP server in **Assistant → Manage MCP Servers**. The llmOnHand connector uses the Studio launcher.

## Blender

Open the Blender integration in the chat tools menu. Install the supplied add-on in Blender, enable it, and start its local connection. Match the port in the setup dialog. Disconnect when you finish working.
