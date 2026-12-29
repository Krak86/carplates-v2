namespace Carsua.Partners.Api;

/// <summary>How a call ended; <see cref="Value"/> is set only with <see cref="ApiStatus.Ok"/>.</summary>
/// <remarks>Not a record: a generated <c>ToString</c> would print the value, which can be a new key.</remarks>
public sealed class ApiResult<T>(ApiStatus status, T? value = null)
    where T : class
{
    public ApiStatus Status { get; } = status;

    public T? Value { get; } = value;
}
