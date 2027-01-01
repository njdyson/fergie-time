# Recorded movement used in 3D

`build.py` makes `src/match/three/moves.ts`: real people walking, running, standing, kicking and jumping, which the 3D view plays on our players. It only needs running again to add or change a movement.

The recordings are from the Carnegie Mellon University Motion Capture Database, in the BVH version Bruce Hahne made. The university's terms, as quoted in the notes that come with that version (its own site could not be reached when this was made):

> This data is free for use in research projects. You may include this data in commercially-sold products, but you may not resell this data directly, even in converted form.

So it is fine in the game, and not fine as a pack of movements for sale. They ask for this credit, which is also at the top of `moves.ts`:

> The data used in this project was obtained from mocap.cs.cmu.edu. The database was created with funding from NSF EIA-0196217.

The recordings themselves are not kept here. Put the BVH files named at the bottom of `build.py` in one folder, and then:

    pip install numpy
    python tools/moves/build.py path/to/folder

- Each movement becomes rows of numbers in the terms `body.ts` uses: where hips, ankles and hands are and which way knees, elbows, chest and hips point. Only the shape of the movement is kept, scaled to our player's limbs. The order of the numbers must match `AT` in `recorded.ts`.
- A walk or run is one full stride, from the left foot landing to the left foot landing again, with the foot on the ground made to go back at a steady speed.
- The fastest real run is 4.3 metres a second. Anything quicker is that run with a longer, quicker stride. The database has runs marked as faster (subjects 141 and 143), but the runners fall at four times the speed of gravity, so those were filmed at half the rate they claim.
- Kicks and the jump are timed from contact and from the top of the jump.
- Dives, tackles, throw-ins, knee slides and celebrations are made by hand in `body.ts`, because the database has none that fit.
