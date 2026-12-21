#pragma once
#include "raylib.h"

inline void DrawScene(Vector2 pos) {
	DrawCircleV(pos,28,SKYBLUE);
	DrawCircleLines((int)pos.x,(int)pos.y,28,RAYWHITE);
}
