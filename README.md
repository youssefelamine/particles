# Particles

I’ve always thought those computer vision demos where people interact with things using just their hands were pretty cool, so I wanted to try building something along those lines myself.

The idea was to use my webcam to create and manipulate objects in real time, but instead of just drawing in the air or moving things around, I thought it would be fun to give those objects some mathematical properties and see how they could influence particles on the screen.

Particles turns your live webcam into an interactive workspace where you can create and manipulate 2D mathematical fields using just your hands. Small white particles move across the screen, reacting to the fields you create and revealing how they influence motion.

You can draw directional vectors, create vortices, attractors, and repulsors, move them around, and the particles respond to the forces they generate.

Particles runs directly in the browser, with your webcam as the background.

Using hand gestures, you can create and manipulate four types of fields:

- **Directional vectors:** Push particles in a particular direction.
- **Vortices:** Apply rotational acceleration around a point.
- **Attractors:** Pull particles toward a center.
- **Repulsors:** Push particles away from a center.

You can move them around, change their strength, adjust their direction or radius, and combine multiple fields to see how they affect particle motion.

The particles respond to the combined acceleration of all active fields.

There's also an optional visualization of the acceleration field if you want to see what's happening mathematically.

## The Mathematics

Particles uses mathematical acceleration fields to influence the motion of particles.

Each field defines an acceleration vector at every point in space. When multiple fields are present, their contributions are added together.

### Directional Vectors

A directional vector applies acceleration in a chosen direction, with its influence decreasing farther from its origin.

$$
\mathbf{a}(\mathbf{x}) =
A\hat{\mathbf{d}}
\exp\left(-\frac{\|\mathbf{x}-\mathbf{p}\|^2}{2\sigma^2}\right)
$$

Where:

- $A$ is the field strength.
- $\hat{\mathbf{d}}$ is the unit direction vector.
- $\mathbf{p}$ is the vector's origin.
- $\sigma$ controls how quickly its influence decreases with distance.

### Vortices

A vortex applies tangential acceleration around a center, causing nearby particles to curve around it.

$$
\mathbf{a}(\mathbf{x}) =
S\exp\left(-\frac{\|\mathbf{r}\|^2}{2\sigma^2}\right)
\frac{(r_y,-r_x)}{\sqrt{\|\mathbf{r}\|^2+\varepsilon^2}}
$$

Where $\mathbf{r}=\mathbf{x}-\mathbf{c}$ is the displacement from the vortex center.

Reversing the vortex changes the direction of its tangential acceleration.

### Attractors and Repulsors

Attractors accelerate particles toward their center, while repulsors accelerate them outward.

$$
\mathbf{a}(\mathbf{x}) =
\pm S
\exp\left(-\frac{\|\mathbf{r}\|^2}{2\sigma^2}\right)
\frac{\mathbf{r}}{\sqrt{\|\mathbf{r}\|^2+\varepsilon^2}}
$$

The negative sign represents attraction, while the positive sign represents repulsion.

### Combining Fields

When multiple fields overlap, their acceleration contributions are summed:

$$
\mathbf{a}_{\text{total}}(\mathbf{x}) =
\sum_{i=1}^{N}\mathbf{a}_i(\mathbf{x})
$$

The particle simulation uses this resulting acceleration to update velocity and position over time.

### What the Arrows on Screen Mean

Particles includes an optional acceleration-field visualization.

The small arrows displayed across the screen represent the **combined acceleration field** at sampled positions.

- **Arrow direction:** Shows the direction of acceleration at that point.
- **Arrow length:** Represents acceleration magnitude, scaled for readability.
- **Overlapping fields:** Can reinforce or cancel one another.
- **Particle trajectories:** Show how particles move under the field over time.

The arrows represent **acceleration, not velocity or particle trajectories**.

Their displayed lengths are capped for readability, so they should not be interpreted as an unlimited linear representation of acceleration strength.

The simulation uses abstract acceleration fields rather than a physically calibrated model of fluids, gravity, or electromagnetism.

## Hand Gestures

Particles uses MediaPipe to track your hand through the webcam. Most interactions are controlled by pinching your thumb and index finger together.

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

The different fields worked, but watching particles move around wasn't quite as exciting as I had hoped.

I could keep adding more fields and improving the visuals, but I think there's a more interesting direction to explore.

So I'm leaving the project here as an experiment and moving on to another project that builds on the same general idea.


