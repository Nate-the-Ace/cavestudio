//! Draws a cave on the graphics card. Screen and print run the same shader; print asks for it a tile at a time.

mod curve;
mod look;
pub use look::{Look, Style};

use studio_cave::Leg;

/// The drawing code. The app's page runs the same on its own graphics card connection.
pub const CODE: &str = include_str!("ink.wgsl");

/// What part of the drawing to paint. Every tile of one picture shares all of this except `tile_px`, so neighbouring
/// tiles do the same sums for the same spot and join exactly.
#[repr(C)]
#[derive(Clone, Copy, Debug, Default, bytemuck::Pod, bytemuck::Zeroable)]
pub struct View {
    /// Cave position of the whole picture's top left corner.
    pub origin_ft: [f32; 2],
    pub ft_per_px: f32,
    /// Keeps ink the same thickness on paper at any zoom.
    pub px_per_in: f32,
    pub lamp_ft: [f32; 2],
    pub lamp_dir: f32,
    pub lamp_on: f32,
    /// Where this tile's top left corner is in the whole picture.
    pub tile_px: [f32; 2],
    /// Lowest and highest point, for colour by depth.
    pub z_range: [f32; 2],
    /// Outline of a detail window: middle x, y and half width, height, in feet. Zero size draws none.
    pub frame: [f32; 4],
    /// Size of one screen point in pixels, for drag handles. Zero in print, which has none.
    pub handle_px: f32,
    pub pad: [f32; 3],
    pub look: Look,
}

/// Lowest and highest corner of a cave, in feet.
pub fn bounds(legs: &[Leg]) -> ([f32; 3], [f32; 3]) {
    legs.iter()
        .flat_map(|l| [l.a, l.b])
        .fold(([f32::MAX; 3], [f32::MIN; 3]), |(lo, hi), p| {
            (
                std::array::from_fn(|i| lo[i].min(p[i])),
                std::array::from_fn(|i| hi[i].max(p[i])),
            )
        })
}

const CELL: f32 = 20.0;
/// The most squares.
const MOST: f32 = 1e6;
/// Paint reaches this far past a wall.
const REACH: f32 = 20.0;

#[repr(C)]
#[derive(Clone, Copy, bytemuck::Pod, bytemuck::Zeroable)]
struct Grid {
    origin: [f32; 2],
    cell: f32,
    pad: f32,
    dims: [u32; 2],
    pad2: [u32; 2],
}

/// Sorts legs into squares, so a pixel checks the few near it.
fn sort_into_squares(legs: &[Leg]) -> (Grid, Vec<u32>, Vec<u32>) {
    let (lo, hi) = bounds(legs);
    let far = REACH + legs.iter().fold(0.0f32, |m, l| m.max(l.ra).max(l.rb));
    let origin = [lo[0] - far, lo[1] - far];
    // larger squares when a cave is so spread out that it would take too many
    let wide = [0, 1].map(|i| hi[i] + far - origin[i]);
    let cell = CELL
        .max((wide[0] * wide[1] / MOST).sqrt())
        .max(wide[0].max(wide[1]) / MOST);
    let dims = wide.map(|w| ((w / cell).ceil() as u32).max(1));
    let mut cells = vec![Vec::new(); (dims[0] * dims[1]) as usize];
    for (n, l) in legs.iter().enumerate() {
        let near = l.ra.max(l.rb) + REACH + cell * 0.708;
        let d = [l.b[0] - l.a[0], l.b[1] - l.a[1]];
        let run = [0, 1].map(|i| {
            let at = |v: f32| ((v - origin[i]) / cell).max(0.0) as u32;
            at(l.a[i].min(l.b[i]) - near)..=at(l.a[i].max(l.b[i]) + near).min(dims[i] - 1)
        });
        for y in run[1].clone() {
            for x in run[0].clone() {
                let v = [
                    origin[0] + (x as f32 + 0.5) * cell - l.a[0],
                    origin[1] + (y as f32 + 0.5) * cell - l.a[1],
                ];
                let t = ((v[0] * d[0] + v[1] * d[1]) / (d[0] * d[0] + d[1] * d[1]).max(1e-6)).clamp(0.0, 1.0);
                if (v[0] - d[0] * t).hypot(v[1] - d[1] * t) < near {
                    cells[(y * dims[0] + x) as usize].push(n as u32);
                }
            }
        }
    }
    let (mut starts, mut items) = (vec![0], Vec::new());
    for c in &cells {
        items.extend_from_slice(c);
        starts.push(items.len() as u32);
    }
    if items.is_empty() {
        items.push(0); // the card refuses an empty list
    }
    (
        Grid {
            origin,
            cell,
            pad: 0.0,
            dims,
            pad2: [0; 2],
        },
        starts,
        items,
    )
}

pub struct Ink {
    pipeline: wgpu::RenderPipeline,
    parts: [(wgpu::Buffer, wgpu::BindGroup); 2],
}

impl Ink {
    /// `legs` must not be empty.
    pub fn new(device: &wgpu::Device, format: wgpu::TextureFormat, legs: &[Leg]) -> Self {
        use wgpu::util::{BufferInitDescriptor, DeviceExt};
        let legs = &*curve::bend(legs);
        let (grid, starts, items) = sort_into_squares(legs);
        let make = |contents: &[u8], usage| {
            device.create_buffer_init(&BufferInitDescriptor {
                label: None,
                contents,
                usage,
            })
        };
        let storage = wgpu::BufferUsages::STORAGE;
        let rest = [
            make(bytemuck::bytes_of(&grid), wgpu::BufferUsages::UNIFORM),
            make(bytemuck::cast_slice(legs), storage),
            make(bytemuck::cast_slice(&starts), storage),
            make(bytemuck::cast_slice(&items), storage),
        ];
        let shader = device.create_shader_module(wgpu::ShaderModuleDescriptor {
            label: Some("ink"),
            source: wgpu::ShaderSource::Wgsl(CODE.into()),
        });
        let pipeline = device.create_render_pipeline(&wgpu::RenderPipelineDescriptor {
            label: Some("ink"),
            layout: None,
            vertex: wgpu::VertexState {
                module: &shader,
                entry_point: Some("vs"),
                compilation_options: Default::default(),
                buffers: &[],
            },
            primitive: Default::default(),
            depth_stencil: None,
            multisample: Default::default(),
            fragment: Some(wgpu::FragmentState {
                module: &shader,
                entry_point: Some("fs"),
                compilation_options: Default::default(),
                targets: &[Some(format.into())],
            }),
            multiview_mask: None,
            cache: None,
        });
        let layout = pipeline.get_bind_group_layout(0);
        let parts = [(); 2].map(|()| {
            let view = device.create_buffer(&wgpu::BufferDescriptor {
                label: Some("view"),
                size: size_of::<View>() as u64,
                usage: wgpu::BufferUsages::UNIFORM | wgpu::BufferUsages::COPY_DST,
                mapped_at_creation: false,
            });
            let entries: Vec<_> = std::iter::once(&view)
                .chain(&rest)
                .enumerate()
                .map(|(i, b)| wgpu::BindGroupEntry {
                    binding: i as u32,
                    resource: b.as_entire_binding(),
                })
                .collect();
            let bind = device.create_bind_group(&wgpu::BindGroupDescriptor {
                label: None,
                layout: &layout,
                entries: &entries,
            });
            (view, bind)
        });
        Self { pipeline, parts }
    }

    /// `part` is 0 for the map and 1 for a detail window in the same picture.
    pub fn draw(&self, queue: &wgpu::Queue, pass: &mut wgpu::RenderPass<'_>, part: usize, view: &View) {
        let (buffer, bind) = &self.parts[part];
        queue.write_buffer(buffer, 0, bytemuck::bytes_of(view));
        pass.set_pipeline(&self.pipeline);
        pass.set_bind_group(0, bind, &[]);
        pass.draw(0..3, 0..1);
    }
}

/// Draws without a window: for print and for tests.
pub struct Offscreen {
    device: wgpu::Device,
    queue: wgpu::Queue,
    ink: Ink,
}

const RGBA: wgpu::TextureFormat = wgpu::TextureFormat::Rgba8Unorm;

impl Offscreen {
    pub fn new(legs: &[Leg]) -> Result<Self, String> {
        if legs.is_empty() {
            return Err("this cave has no passages to draw".into());
        }
        let instance = wgpu::Instance::new(wgpu::InstanceDescriptor::new_without_display_handle());
        let adapter = pollster::block_on(instance.request_adapter(&Default::default())).map_err(|e| e.to_string())?;
        let (device, queue) =
            pollster::block_on(adapter.request_device(&Default::default())).map_err(|e| e.to_string())?;
        let ink = Ink::new(&device, RGBA, legs);
        Ok(Self { device, queue, ink })
    }

    /// RGBA, row by row.
    pub fn image(&self, view: &View, w: u32, h: u32) -> Result<Vec<u8>, String> {
        let size = wgpu::Extent3d {
            width: w,
            height: h,
            depth_or_array_layers: 1,
        };
        let texture = self.device.create_texture(&wgpu::TextureDescriptor {
            label: None,
            size,
            mip_level_count: 1,
            sample_count: 1,
            dimension: wgpu::TextureDimension::D2,
            format: RGBA,
            usage: wgpu::TextureUsages::RENDER_ATTACHMENT | wgpu::TextureUsages::COPY_SRC,
            view_formats: &[],
            texture_binding_view_dimension: None,
        });
        let row = (w * 4).next_multiple_of(wgpu::COPY_BYTES_PER_ROW_ALIGNMENT);
        let out = self.device.create_buffer(&wgpu::BufferDescriptor {
            label: None,
            size: u64::from(row) * u64::from(h),
            usage: wgpu::BufferUsages::COPY_DST | wgpu::BufferUsages::MAP_READ,
            mapped_at_creation: false,
        });
        let mut enc = self.device.create_command_encoder(&Default::default());
        {
            let target = texture.create_view(&Default::default());
            let mut pass = enc.begin_render_pass(&wgpu::RenderPassDescriptor {
                color_attachments: &[Some(wgpu::RenderPassColorAttachment {
                    view: &target,
                    depth_slice: None,
                    resolve_target: None,
                    ops: wgpu::Operations {
                        load: wgpu::LoadOp::Clear(wgpu::Color::WHITE),
                        store: wgpu::StoreOp::Store,
                    },
                })],
                ..Default::default()
            });
            self.ink.draw(&self.queue, &mut pass, 0, view);
        }
        let layout = wgpu::TexelCopyBufferLayout {
            offset: 0,
            bytes_per_row: Some(row),
            rows_per_image: None,
        };
        enc.copy_texture_to_buffer(
            texture.as_image_copy(),
            wgpu::TexelCopyBufferInfo { buffer: &out, layout },
            size,
        );
        self.queue.submit([enc.finish()]);
        let (tx, rx) = std::sync::mpsc::channel();
        out.slice(..).map_async(wgpu::MapMode::Read, move |r| drop(tx.send(r)));
        self.device
            .poll(wgpu::PollType::Wait {
                submission_index: None,
                timeout: None,
            })
            .map_err(|e| e.to_string())?;
        rx.recv().map_err(|e| e.to_string())?.map_err(|e| e.to_string())?;
        let data = out.slice(..).get_mapped_range().map_err(|e| e.to_string())?;
        Ok(data
            .chunks(row as usize)
            .flat_map(|r| &r[..w as usize * 4])
            .copied()
            .collect())
    }
}
