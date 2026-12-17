//! Reading a texture: DDS (straight, BC1-BC3 blocks, and BC4, BC5 and BC7 through `bcx`) and
//! TGA, as the viewer reads them. Taken out of viewcore unchanged (`viewcore::img` and
//! `viewcore::bcx` are these modules), so the MCP server can decode a texture without the
//! viewer's engine (its Lua and physics).

pub mod bcx;
pub mod img;
