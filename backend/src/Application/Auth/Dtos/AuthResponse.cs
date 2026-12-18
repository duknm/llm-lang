namespace CodeForge.Application.Auth.Dtos;

public record AuthResponse(string AccessToken, UserResponse User);
