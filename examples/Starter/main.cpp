#include "raylib.h"
#include "include/scene.h"

int main() {
	constexpr int screenWidth=1280;
	constexpr int screenHeight=720;
	InitWindow(screenWidth,screenHeight,"Raylib Studio");
	SetTargetFPS(60);

	Vector2 player={640,360};
	while(!WindowShouldClose()) {
		float dt=GetFrameTime();
		const float speed=320.0f*dt;
		if(IsKeyDown(KEY_A) || IsKeyDown(KEY_LEFT)) player.x-=speed;
		if(IsKeyDown(KEY_D) || IsKeyDown(KEY_RIGHT)) player.x+=speed;
		if(IsKeyDown(KEY_W) || IsKeyDown(KEY_UP)) player.y-=speed;
		if(IsKeyDown(KEY_S) || IsKeyDown(KEY_DOWN)) player.y+=speed;
		if(IsMouseButtonPressed(MOUSE_BUTTON_LEFT)) player=GetMousePosition();

		BeginDrawing();
		ClearBackground({20,20,24,255});
		DrawScene(player);
		DrawText("WASD / arrows: move",32,32,24,RAYWHITE);
		DrawText("Click: teleport",32,66,24,GRAY);
		DrawFPS(screenWidth-110,24);
		EndDrawing();
	}
	CloseWindow();
	return 0;
}
