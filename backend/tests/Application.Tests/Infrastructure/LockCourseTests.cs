// LỊCH SỬ THAY ĐỔI
// 2026-12-28: tạo file

using System.Data;
using System.Data.Common;
using Llm.Infrastructure.Persistence;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Diagnostics;

namespace Llm.Application.Tests.Infrastructure;

public class LockCourseTests
{
    private class FakeTransaction(DbConnection connection) : DbTransaction
    {
        public bool IsDisposed { get; private set; }
        public override IsolationLevel IsolationLevel => IsolationLevel.ReadCommitted;
        protected override DbConnection DbConnection => connection;
        public override void Commit() { }
        public override void Rollback() { }
        protected override void Dispose(bool disposing) => IsDisposed = true;
    }

    /// <summary>Pretends to connect and to start a transaction, then fails at the first command.</summary>
    private class FailingCommands : IDbConnectionInterceptor, IDbTransactionInterceptor, IDbCommandInterceptor
    {
        public FakeTransaction? Transaction { get; private set; }

        public ValueTask<InterceptionResult> ConnectionOpeningAsync(
            DbConnection connection, ConnectionEventData eventData, InterceptionResult result, CancellationToken cancellationToken = default) =>
            ValueTask.FromResult(InterceptionResult.Suppress());

        public ValueTask<InterceptionResult<DbTransaction>> TransactionStartingAsync(
            DbConnection connection, TransactionStartingEventData eventData, InterceptionResult<DbTransaction> result,
            CancellationToken cancellationToken = default)
        {
            Transaction = new FakeTransaction(connection);
            return ValueTask.FromResult(InterceptionResult<DbTransaction>.SuppressWithResult(Transaction));
        }

        public InterceptionResult<DbCommand> CommandCreating(CommandCorrelatedEventData eventData, InterceptionResult<DbCommand> result) =>
            throw new TimeoutException("lock");
    }

    [Fact]
    public async Task WhenLockingFails_TheTransactionIsDisposed()
    {
        var database = new FailingCommands();
        await using var db = new AppDbContext(
            new DbContextOptionsBuilder<AppDbContext>().UseNpgsql("Host=unused").AddInterceptors(database).Options, TimeProvider.System);

        await Assert.ThrowsAsync<TimeoutException>(() => db.LockCourseAsync(Guid.NewGuid(), CancellationToken.None));

        Assert.True(database.Transaction!.IsDisposed);
        Assert.Null(db.Database.CurrentTransaction);
    }
}
