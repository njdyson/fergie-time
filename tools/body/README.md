# The body used in 3D

`build.py` makes `src/match/three/player.bin`, the one dressed footballer that every player in the 3D view is made from. It only needs running again to change his build or his kit.

The body comes from [MakeHuman](https://github.com/makehumancommunity/mpfb2), whose body, shape, expression and bone weight files are released under CC0, so they can be used freely with no credit owed. Only those data files are used, none of its code, and they are not kept here: download the repository and point the script at its `src/mpfb/data` folder.

    pip install numpy scipy scikit-image trimesh embreex shapely fast-simplification
    python tools/body/build.py path/to/mpfb2/src/mpfb/data

It takes about half a minute and does this:

1. Mixes an athletic man (`MIX` in `human.py`), 1.8 m tall, standing with his arms out. Players are scaled from there.
2. Cuts a shirt and shorts from the space around him and drops them on to him as cloth, which is where the creases come from. Socks and boots are skins a few millimetres out.
3. Works out how much open sky each corner sees, for soft shading, and which bones it follows.
4. Writes three copies: one detailed, one for players a little way off, and a simple one for those far away.

His head comes in three copies too, the closest with every corner it was made with. Beside them are the ways one face can differ from another, and the ways a face can move (`MORPH`), each kept as how far it shifts the corners it touches. The names must match `SHAPES` and `MOVES` in `figure.ts`.

Cloth is left 3 cm too long, and each corner knows how far inside the hem it is. The game trims it there, which gives clean edges whatever the triangles do.

The order of the bones, and the parts (`shirt` 0, `shorts` 1, `sock` 2, `boot` 3, `bare` 4, `hand` 5, `head` 6), must match `src/match/three/figure.ts`.
