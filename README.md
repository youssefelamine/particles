# Particles

I’ve always thought those computer vision demos where people interact with things using just their hands were pretty cool, so I wanted to try building something along those lines myself.

The idea was to use my webcam to create and manipulate objects in real time, but instead of just drawing in the air or moving things around, I thought it would be fun to give those objects some mathematical properties and see how they could influence particles on the screen.

Particles turns your live webcam into an interactive workspace where you can create and manipulate 2D mathematical fields using just your hands. Small white particles move across the screen, reacting to the fields you create and revealing how they influence motion.

You can draw directional vectors, create vortices, attractors, and repulsors, move them around, and the particles respond to the forces they generate.


Flow Painter runs directly in the browser, with your webcam as the background.

Using hand gestures, you can create and manipulate four types of fields:

- **Directional vectors:** Push particles in a particular direction.
- **Vortices:** Apply rotational acceleration around a point.
- **Attractors:** Pull particles toward a center.
- **Repulsors:** Push particles away from a center.

You can move them around, change their strength, adjust their direction or radius, and combine multiple fields to see how they affect particle motion.

The particles respond to the combined acceleration of all active fields.

There's also an optional visualization of the acceleration field if you want to see what's happening mathematically.

## Hand Gestures

Flow Painter uses MediaPipe to track your hand through the webcam. Most interactions are controlled by pinching your thumb and index finger together.

### Creating Fields

First, select the field type from the on-screen controls.

| Action | Gesture |
|---|---|
| **Create a directional vector** | Pinch in an empty area, then drag in the direction you want the vector to point. Release to finish. |
| **Create a vortex** | Pinch in an empty area to define its center, then drag outward to set its radius. Release to finish. |
| **Create an attractor** | Same gesture as a vortex, with the Attractor tool selected. |
| **Create a repulsor** | Same gesture as a vortex, with the Repulsor tool selected. |

### Manipulating Fields

| Action | Gesture |
|---|---|
| **Move a field** | Pinch its center and drag it to a new position. |
| **Change a vector's direction and magnitude** | Pinch its arrowhead and drag it. |
| **Resize a radial field** | Pinch its radius handle and drag inward or outward. |
| **Finish an interaction** | Release the pinch by separating your thumb and index finger. |

### Additional Controls

Field strength can be adjusted using the **+** and **−** controls. You can also reverse a vortex's rotation, delete selected fields, or clear all fields.

**Tip:** The interaction point is the midpoint between your thumb and index fingertips, not the tip of your index finger. Aim the center of your pinch at the object or handle you want to manipulate.

All field creation and editing interactions are also available using a mouse.

## Built With

- TypeScript
- Vite
- HTML Canvas 2D
- MediaPipe Hand Landmarker
- Vitest

Everything runs locally in the browser, including hand tracking.

The simulation uses simple mathematical acceleration fields and numerical integration to update particle motion. It's not meant to be a physically accurate fluid or electromagnetic simulation.

## Running It

You'll need Node.js, npm, and a webcam.

Clone the repository:

```bash
git clone https://github.com/YOUR_USERNAME/flow-painter.git
cd flow-painter
```

Install dependencies:

```bash
npm install
```

Start the application:

```bash
npm run dev
```

Open the local address shown in your terminal and allow camera access.

To run the tests and other checks:

```bash
npm run check
```


Fun project, especially figuring out the hand tracking and getting the gestures to feel natural.

It was also interesting to experiment with different mathematical fields and see how their effects could be combined.

But after playing around with the finished prototype, I realized something: the mathematics was more interesting than the visuals.

The different fields worked, but watching particles move around wasn't quite as exciting as I'd imagined.

I could keep adding more fields and improving the visuals, but I think there's a more interesting direction to explore.

So I'm leaving Flow Painter here as a fun experiment and moving on to another project that builds on the same general idea.


